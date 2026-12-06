"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";

export type ViewPreset = "front" | "top" | "bottom" | "right" | "left";
export type ViewerItem = { id: string; bytes: ArrayBuffer; visible: boolean; offset?: number; flat?: boolean };
export type ViewerHandle = { view: (p: ViewPreset) => void; reset: () => void; png: () => string | null };

let draco: DRACOLoader | null = null;
function dracoLoader() {
  if (!draco) {
    draco = new DRACOLoader();
    draco.setDecoderPath("/draco/");
  }
  return draco;
}
const geomCache = new Map<string, Promise<THREE.BufferGeometry>>();
/** Decodes a stored scan once (Draco). */
export function decodeScan(id: string, bytes: ArrayBuffer): Promise<THREE.BufferGeometry> {
  let p = geomCache.get(id);
  if (!p) {
    p = new Promise<THREE.BufferGeometry>((resolve, reject) => dracoLoader().parse(bytes.slice(0), (g) => (g.computeVertexNormals(), resolve(g)), reject));
    geomCache.set(id, p);
  }
  return p;
}

const STONE = "#E9E3D6";

/** The 3D view of a visit's scans: orbit, preset views, scanner colours or stone. */
export const Viewer3D = forwardRef<ViewerHandle, { items: ViewerItem[]; stone: boolean; onInfo?: (id: string, info: { triangles: number; size: [number, number, number] }) => void }>(function Viewer3D({ items, stone, onInfo }, ref) {
  const host = useRef<HTMLDivElement>(null);
  const state = useRef<{ renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; controls: OrbitControls; group: THREE.Group; meshes: Map<string, THREE.Mesh> } | null>(null);

  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 5000);
    camera.up.set(0, 0, 1);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7f78, 1.6));
    const d1 = new THREE.DirectionalLight(0xffffff, 1.6);
    d1.position.set(80, 120, 160);
    const d2 = new THREE.DirectionalLight(0xffffff, 0.8);
    d2.position.set(-100, -60, -80);
    scene.add(d1, d2);
    const group = new THREE.Group();
    scene.add(group);
    state.current = { renderer, scene, camera, controls, group, meshes: new Map() };
    const resize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();
    let raf = 0;
    const loop = () => {
      controls.update();
      renderer.render(scene, camera);
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
      el.removeChild(renderer.domElement);
      state.current = null;
    };
  }, []);

  const fit = (preset: ViewPreset = "front") => {
    const s = state.current;
    if (!s) return;
    const box = new THREE.Box3();
    s.group.children.forEach((m) => m.visible && box.expandByObject(m));
    if (box.isEmpty()) return;
    const c = box.getCenter(new THREE.Vector3());
    const r = box.getSize(new THREE.Vector3()).length() / 2;
    // Fit the narrower of the two view angles (a phone held upright is narrow, not short).
    const vHalf = (s.camera.fov * Math.PI) / 360;
    const hHalf = Math.atan(Math.tan(vHalf) * s.camera.aspect);
    const dist = (r / Math.sin(Math.min(vHalf, hHalf))) * 1.05;
    const dir = { front: [0, 1, 0.15], top: [0, 0.001, 1], bottom: [0, 0.001, -1], right: [1, 0, 0.1], left: [-1, 0, 0.1] }[preset];
    s.camera.position.copy(c).add(new THREE.Vector3(...(dir as [number, number, number])).normalize().multiplyScalar(dist));
    s.controls.target.copy(c);
    s.camera.near = dist / 100;
    s.camera.far = dist * 10;
    s.camera.updateProjectionMatrix();
  };

  useImperativeHandle(ref, () => ({
    view: (p) => fit(p),
    reset: () => fit("front"),
    png: () => state.current?.renderer.domElement.toDataURL("image/png") ?? null,
  }));

  // Load / show / hide the meshes.
  useEffect(() => {
    const s = state.current;
    if (!s) return;
    let alive = true;
    const first = s.meshes.size === 0;
    void Promise.all(
      items.map(async (it) => {
        let mesh = s.meshes.get(it.id);
        if (!mesh) {
          const g = await decodeScan(it.id, it.bytes);
          if (!alive || !state.current) return;
          mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, flatShading: Boolean(it.flat) }));
          s.meshes.set(it.id, mesh);
          s.group.add(mesh);
          g.computeBoundingBox();
          const size = g.boundingBox!.getSize(new THREE.Vector3());
          onInfo?.(it.id, { triangles: (g.index ? g.index.count : g.getAttribute("position").count) / 3, size: [size.x, size.y, size.z] });
        }
        mesh.visible = it.visible;
        mesh.position.z = it.offset ?? 0;
      })
    ).then(() => {
      if (!alive) return;
      for (const [id, m] of s.meshes) if (!items.some((i) => i.id === id)) (s.group.remove(m), s.meshes.delete(id));
      if (first && s.meshes.size) fit("front");
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  // Colour mode.
  useEffect(() => {
    const s = state.current;
    if (!s) return;
    for (const m of s.meshes.values()) {
      const mat = m.material as THREE.MeshStandardMaterial;
      const hasColor = Boolean((m.geometry as THREE.BufferGeometry).getAttribute("color"));
      mat.vertexColors = !stone && hasColor;
      mat.color.set(stone || !hasColor ? STONE : "#ffffff");
      mat.needsUpdate = true;
    }
  });

  return <div ref={host} className="h-full w-full" />;
});
