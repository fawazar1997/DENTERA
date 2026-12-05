// Dentera Imaging: Draco-encodes a welded mesh off the page.
// In: { id, positions: Float32Array, indices: Uint32Array, colors?: Uint8Array, positionBits, colorBits, level }
// Out: { id, drc: Uint8Array } or { id, error }.
importScripts("draco_encoder.js");
var ready = null;
function load() {
  // Wrapped in an object: the module has a then() of its own.
  ready = ready || new Promise(function (resolve) {
    DracoEncoderModule({ onModuleLoaded: function (m) { resolve({ m: m }); } });
  });
  return ready;
}
self.onmessage = function (e) {
  var d = e.data;
  load().then(function (box) {
    var E = box.m;
    var encoder = new E.Encoder();
    var builder = new E.MeshBuilder();
    var mesh = new E.Mesh();
    var points = d.positions.length / 3;
    builder.AddFacesToMesh(mesh, d.indices.length / 3, d.indices);
    builder.AddFloatAttributeToMesh(mesh, E.POSITION, points, 3, d.positions);
    if (d.colors) builder.AddUInt8Attribute(mesh, E.COLOR, points, 3, d.colors);
    var speed = 10 - d.level;
    encoder.SetSpeedOptions(speed, speed);
    encoder.SetAttributeQuantization(E.POSITION, d.positionBits);
    if (d.colors) encoder.SetAttributeQuantization(E.COLOR, d.colorBits);
    encoder.SetEncodingMethod(E.MESH_EDGEBREAKER_ENCODING);
    var data = new E.DracoInt8Array();
    var length = encoder.EncodeMeshToDracoBuffer(mesh, data);
    var out = new Uint8Array(length);
    for (var i = 0; i < length; i++) out[i] = data.GetValue(i);
    E.destroy(data); E.destroy(mesh); E.destroy(builder); E.destroy(encoder);
    if (!length) throw new Error("draco-encode");
    self.postMessage({ id: d.id, drc: out }, [out.buffer]);
  }).catch(function (err) {
    self.postMessage({ id: d.id, error: (err && err.message) || "draco" });
  });
};
