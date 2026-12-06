// How the Servier Medical Art drawings in public/imaging/slots were made (see CREDITS.txt there).
// Source SVGs: github.com/duerrsimon/bioicons, static/icons/cc-by-3.0/Human_physiology/Servier.
// Element numbers count the drawing's shapes in document order (clip paths included).
//   ex_front   paranasal-sinus-head  {"keep":"1-29","dark":["rgb(158, 215, 232)"],"whiteIdx":"27","outlineIdx":"27","outlineW":2.2,"sw":1.6,"pad":4}
//   ex_smile   paranasal-sinus-head  {"keep":"1-26,29", …, "extra": "<the smile>"}
//   ex_profile salivary-glands       {"keep":"4,38-41,92,95-97,99,101","darkIdx":"40,95","sw":2.4,"viewBox":"70 -215 520 730","extra":"<head top and back>"}
//   occ_upper  teeth-adult           {"sw":1.15,"viewBox":"-3 1 233 213"}   occ_lower: "viewBox":"-3 229 233 210"
//   xr_ceph    head-neck-veins       {"drop":"44,61,84,91,95,98,101,103-124,139-141","sw":1.3,"viewBox":"8 0 318 352"}
// The "extra" markup of each file is kept in the SVG itself (the last <g>).
// Servier drawing → grey line art: keeps chosen elements, turns features grey and skin white, crops.
// usage: node extract.cjs in.svg out.svg '{"keep":"0-29","dark":["rgb(158, 215, 232)"],"sw":1.2,"pad":6}'
const { chromium } = require("playwright");
const fs = require("fs");
(async () => {
  const [inp, out, cfgS] = process.argv.slice(2);
  const cfg = JSON.parse(cfgS || "{}");
  const b = await chromium.launch(); const p = await b.newPage();
  await p.setContent(fs.readFileSync(inp, "utf8"));
  const svg = await p.evaluate((cfg) => {
    const INK = cfg.ink || "#9b9b9b";
    const inRanges = (i, spec) => spec.split(",").some((r) => { const [a, z] = r.split("-").map(Number); return i >= a && i <= (z ?? a); });
    const root = document.querySelector("svg");
    root.querySelectorAll("text").forEach((t) => t.remove());
    const els = [...root.querySelectorAll("path,polygon,ellipse,circle,polyline,line,rect")];
    const box = { x1: 1e9, y1: 1e9, x2: -1e9, y2: -1e9 };
    els.forEach((e, i) => {
      if (e.closest("defs,clipPath,mask")) return;
      const keep = cfg.keep ? inRanges(i, cfg.keep) : true;
      const drop = cfg.drop ? inRanges(i, cfg.drop) : false;
      if (!keep || drop) { e.remove(); return; }
      const cs = getComputedStyle(e);
      const fill = cs.fill, stroke = cs.stroke;
      const dark = (cfg.dark || []).includes(fill) || (cfg.darkIdx && inRanges(i, cfg.darkIdx));
      const white = cfg.whiteIdx && inRanges(i, cfg.whiteIdx);
      const newFill = fill === "none" ? "none" : dark && !white ? INK : "#ffffff";
      e.removeAttribute("class"); e.removeAttribute("style"); e.removeAttribute("clip-path");
      e.setAttribute("fill", newFill);
      if (stroke && stroke !== "none") {
        e.setAttribute("stroke", INK);
        e.setAttribute("stroke-width", String((parseFloat(cs.strokeWidth) || 1) * (cfg.sw || 1)));
        e.setAttribute("stroke-linecap", "round"); e.setAttribute("stroke-linejoin", "round");
      } else e.setAttribute("stroke", "none");
      if (cfg.outlineIdx && inRanges(i, cfg.outlineIdx)) { e.setAttribute("stroke", INK); e.setAttribute("stroke-width", String(cfg.outlineW || 1)); }
      const bb = e.getBBox(); const m = e.getCTM(); const rs = root.getCTM ? root.getScreenCTM() : null;
      // bbox in root user units (transform-aware)
      const pts = [[bb.x, bb.y], [bb.x + bb.width, bb.y], [bb.x, bb.y + bb.height], [bb.x + bb.width, bb.y + bb.height]].map(([x, y]) => {
        const pt = root.createSVGPoint(); pt.x = x; pt.y = y; return pt.matrixTransform(e.getScreenCTM()).matrixTransform(root.getScreenCTM().inverse());
      });
      if (!(cfg.noBox && inRanges(i, cfg.noBox))) for (const q of pts) { box.x1 = Math.min(box.x1, q.x); box.y1 = Math.min(box.y1, q.y); box.x2 = Math.max(box.x2, q.x); box.y2 = Math.max(box.y2, q.y); }
    });
    root.querySelectorAll("style").forEach((s) => s.remove());
    if (cfg.extra) root.insertAdjacentHTML("beforeend", cfg.extra);
    const pad = cfg.pad ?? 6;
    const vb = cfg.viewBox || [box.x1 - pad, box.y1 - pad, box.x2 - box.x1 + 2 * pad, box.y2 - box.y1 + 2 * pad].map((n) => Math.round(n * 10) / 10).join(" ");
    root.setAttribute("viewBox", vb);
    const [, , w, h] = vb.split(" ");
    root.setAttribute("width", w); root.setAttribute("height", h);
    root.removeAttribute("style");
    return root.outerHTML;
  }, cfg);
  fs.writeFileSync(out, `<!-- From Servier Medical Art (smart.servier.com), CC BY 3.0; recoloured and cropped. -->\n${svg.replace(/xmlns:xlink="[^"]*"/g, "")}\n`);
  await b.close();
})();
