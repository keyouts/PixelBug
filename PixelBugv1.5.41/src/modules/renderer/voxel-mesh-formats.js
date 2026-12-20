"use strict";

(function attach(root, factory) {
  const api = Object.freeze({ create: factory });
  if (root) root.PixelBugVoxelMeshFormats = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createVoxelMeshFormats(dependencies = {}) {
  const { syncVoxelModelFromMap, voxelModeGreedyQuads, voxelModeMaterialName, voxelModeQuadExportPoints, hexToRgb, voxelModeSurfaceFaceDescriptors, voxelModeTriangleNormal, voxelModel, voxelModeSortedCubes } = dependencies;

function buildVoxelModeOBJ(sourceQuads = null) {
  syncVoxelModelFromMap();
  const quads = Array.isArray(sourceQuads) ? sourceQuads : voxelModeGreedyQuads();
  const obj = ["mtllib pixel-bug-voxel-model.mtl", "o PixelBugVoxelModel"];
  const vertices = [];
  const vertexMap = new Map();
  const facesByMaterial = new Map();
  const materialData = new Map();
  const vertexIndex = point => {
    const key = point.join(",");
    if (!vertexMap.has(key)) { vertexMap.set(key, vertices.length + 1); vertices.push(point); }
    return vertexMap.get(key);
  };
  quads.forEach(quad => {
    const name = voxelModeMaterialName(quad.color, quad.material);
    const indices = voxelModeQuadExportPoints(quad).map(vertexIndex);
    if (!facesByMaterial.has(name)) facesByMaterial.set(name, []);
    facesByMaterial.get(name).push(indices);
    materialData.set(name, { color: quad.color, material: quad.material });
  });
  vertices.forEach(vertex => obj.push(`v ${vertex[0]} ${vertex[1]} ${vertex[2]}`));
  facesByMaterial.forEach((faces, name) => {
    obj.push(`usemtl ${name}`);
    faces.forEach(indices => obj.push(`f ${indices.join(" ")}`));
  });
  const mtl = Array.from(materialData, ([name, item]) => {
    const [r, g, b] = hexToRgb(item.color).map(value => value / 255);
    const metal = item.material === "metal";
    const glass = item.material === "glass";
    const glow = item.material === "glow";
    return [`newmtl ${name}`, `Kd ${r.toFixed(4)} ${g.toFixed(4)} ${b.toFixed(4)}`, `Ka ${glow ? r.toFixed(4) : "0"} ${glow ? g.toFixed(4) : "0"} ${glow ? b.toFixed(4) : "0"}`, `Ks ${metal ? "0.8000 0.8000 0.8000" : "0.0500 0.0500 0.0500"}`, `Ns ${metal ? "180" : "24"}`, `d ${glass ? "0.4600" : "1"}`, "illum 2", ""].join("\n");
  }).join("\n");
  return { obj: obj.join("\n"), mtl, faceCount: voxelModeSurfaceFaceDescriptors().length, quadCount: quads.length, vertexCount: vertices.length };
}

function alignVoxelBytes(value) { return (value + 3) & ~3; }

function buildVoxelModeGLB(sourceQuads = null) {
  const quads = Array.isArray(sourceQuads) ? sourceQuads : voxelModeGreedyQuads();
  const buckets = new Map();
  quads.forEach(quad => {
    const material = quad.material || "matte";
    if (!buckets.has(material)) buckets.set(material, { positions: [], normals: [], colors: [] });
    const bucket = buckets.get(material);
    const points = voxelModeQuadExportPoints(quad);
    const normal = voxelModeTriangleNormal(points[0], points[1], points[2]);
    const rgba = [...hexToRgb(quad.color), material === "glass" ? 118 : 255];
    [0,1,2,0,2,3].forEach(index => {
      bucket.positions.push(...points[index]);
      bucket.normals.push(...normal);
      bucket.colors.push(...rgba);
    });
  });
  const materials = Array.from(buckets.keys());
  const chunks = [];
  let byteLength = 0;
  const append = typed => {
    const aligned = alignVoxelBytes(byteLength);
    if (aligned > byteLength) chunks.push({ offset: byteLength, bytes: new Uint8Array(aligned - byteLength) });
    byteLength = aligned;
    const bytes = new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength);
    chunks.push({ offset: byteLength, bytes });
    const result = { byteOffset: byteLength, byteLength: bytes.byteLength };
    byteLength += bytes.byteLength;
    return result;
  };
  const bufferViews = [];
  const accessors = [];
  const primitives = [];
  materials.forEach((material, materialIndex) => {
    const bucket = buckets.get(material);
    const positions = new Float32Array(bucket.positions);
    const normals = new Float32Array(bucket.normals);
    const colors = new Uint8Array(bucket.colors);
    const positionChunk = append(positions);
    const normalChunk = append(normals);
    const colorChunk = append(colors);
    const positionView = bufferViews.push({ buffer: 0, ...positionChunk, target: 34962 }) - 1;
    const normalView = bufferViews.push({ buffer: 0, ...normalChunk, target: 34962 }) - 1;
    const colorView = bufferViews.push({ buffer: 0, ...colorChunk, target: 34962 }) - 1;
    const values = bucket.positions;
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < values.length; i += 3) for (let axis = 0; axis < 3; axis++) { min[axis] = Math.min(min[axis], values[i + axis]); max[axis] = Math.max(max[axis], values[i + axis]); }
    const count = values.length / 3;
    const positionAccessor = accessors.push({ bufferView: positionView, componentType: 5126, count, type: "VEC3", min, max }) - 1;
    const normalAccessor = accessors.push({ bufferView: normalView, componentType: 5126, count, type: "VEC3" }) - 1;
    const colorAccessor = accessors.push({ bufferView: colorView, componentType: 5121, normalized: true, count, type: "VEC4" }) - 1;
    primitives.push({ attributes: { POSITION: positionAccessor, NORMAL: normalAccessor, COLOR_0: colorAccessor }, material: materialIndex, mode: 4 });
  });
  const gltfMaterials = materials.map(material => {
    const entry = { name: material, pbrMetallicRoughness: { baseColorFactor: [1,1,1, material === "glass" ? 0.46 : 1], metallicFactor: material === "metal" ? 0.85 : 0, roughnessFactor: material === "metal" ? 0.24 : material === "glass" ? 0.12 : 0.82 }, doubleSided: material === "glass" };
    if (material === "glass") entry.alphaMode = "BLEND";
    if (material === "glow") entry.emissiveFactor = [0.8,0.8,0.8];
    if (material === "unlit") entry.extensions = { KHR_materials_unlit: {} };
    return entry;
  });
  const binLength = alignVoxelBytes(byteLength);
  const binary = new Uint8Array(binLength);
  chunks.forEach(chunk => binary.set(chunk.bytes, chunk.offset));
  const gltf = { asset: { version: "2.0", generator: "Pixel Bug" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: "Voxel Model" }], meshes: [{ name: "Voxel Model", primitives }], materials: gltfMaterials, buffers: [{ byteLength: binLength }], bufferViews, accessors };
  if (materials.includes("unlit")) gltf.extensionsUsed = ["KHR_materials_unlit"];
  const encoder = new TextEncoder();
  const jsonSource = encoder.encode(JSON.stringify(gltf));
  const jsonLength = alignVoxelBytes(jsonSource.length);
  const total = 12 + 8 + jsonLength + 8 + binLength;
  const output = new Uint8Array(total);
  const view = new DataView(output.buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, jsonLength, true);
  view.setUint32(16, 0x4e4f534a, true);
  output.fill(0x20, 20, 20 + jsonLength);
  output.set(jsonSource, 20);
  const binHeader = 20 + jsonLength;
  view.setUint32(binHeader, binLength, true);
  view.setUint32(binHeader + 4, 0x004e4942, true);
  output.set(binary, binHeader + 8);
  return { bytes: output, quadCount: quads.length, primitiveCount: primitives.length };
}

function voxelModeGlbBytes(gltf, binary) {
  const encoder = new TextEncoder();
  const jsonSource = encoder.encode(JSON.stringify(gltf));
  const jsonLength = alignVoxelBytes(jsonSource.length);
  const binLength = alignVoxelBytes(binary.length);
  const total = 12 + 8 + jsonLength + 8 + binLength;
  const output = new Uint8Array(total);
  const view = new DataView(output.buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, jsonLength, true);
  view.setUint32(16, 0x4e4f534a, true);
  output.fill(0x20, 20, 20 + jsonLength);
  output.set(jsonSource, 20);
  const binHeader = 20 + jsonLength;
  view.setUint32(binHeader, binLength, true);
  view.setUint32(binHeader + 4, 0x004e4942, true);
  output.set(binary, binHeader + 8);
  return output;
}

function voxelModeChunkBytes(name, content, children = new Uint8Array()) {
  const output = new Uint8Array(12 + content.length + children.length);
  const view = new DataView(output.buffer);
  for (let i = 0; i < 4; i++) output[i] = name.charCodeAt(i);
  view.setUint32(4, content.length, true);
  view.setUint32(8, children.length, true);
  output.set(content, 12);
  output.set(children, 12 + content.length);
  return output;
}

function buildVoxelModeVOX() {
  const model = voxelModel();
  const cubes = voxelModeSortedCubes();
  const colorList = Array.from(new Set(cubes.map(cube => cube.color))).slice(0, 255);
  const colorIndex = new Map(colorList.map((value, index) => [value, index + 1]));
  const size = new Uint8Array(12);
  const sizeView = new DataView(size.buffer);
  sizeView.setInt32(0, model.width, true);
  sizeView.setInt32(4, model.depth, true);
  sizeView.setInt32(8, model.height, true);
  const xyzi = new Uint8Array(4 + cubes.length * 4);
  new DataView(xyzi.buffer).setUint32(0, cubes.length, true);
  cubes.forEach((cube, index) => {
    const offset = 4 + index * 4;
    xyzi[offset] = cube.x;
    xyzi[offset + 1] = cube.z;
    xyzi[offset + 2] = model.height - cube.y - 1;
    xyzi[offset + 3] = colorIndex.get(cube.color) || 1;
  });
  const rgba = new Uint8Array(1024);
  for (let index = 0; index < 256; index++) {
    const colorValue = colorList[index] || "#000000";
    const [r, g, b] = hexToRgb(colorValue);
    rgba[index * 4] = r;
    rgba[index * 4 + 1] = g;
    rgba[index * 4 + 2] = b;
    rgba[index * 4 + 3] = index < colorList.length ? 255 : 0;
  }
  const childrenParts = [voxelModeChunkBytes("SIZE", size), voxelModeChunkBytes("XYZI", xyzi), voxelModeChunkBytes("RGBA", rgba)];
  const childrenLength = childrenParts.reduce((sum, part) => sum + part.length, 0);
  const children = new Uint8Array(childrenLength);
  let offset = 0;
  childrenParts.forEach(part => { children.set(part, offset); offset += part.length; });
  const main = voxelModeChunkBytes("MAIN", new Uint8Array(), children);
  const output = new Uint8Array(8 + main.length);
  output.set([86,79,88,32], 0);
  new DataView(output.buffer).setUint32(4, 150, true);
  output.set(main, 8);
  return output;
}

function buildVoxelModeSTL(sourceQuads = null) {
  const quads = Array.isArray(sourceQuads) ? sourceQuads : voxelModeGreedyQuads();
  const triangleCount = quads.length * 2;
  const output = new Uint8Array(84 + triangleCount * 50);
  const title = new TextEncoder().encode("Pixel Bug Voxel Model");
  output.set(title.slice(0, 80), 0);
  const view = new DataView(output.buffer);
  view.setUint32(80, triangleCount, true);
  let offset = 84;
  quads.forEach(quad => {
    const points = voxelModeQuadExportPoints(quad);
    [[0,1,2],[0,2,3]].forEach(indices => {
      const normal = voxelModeTriangleNormal(points[indices[0]], points[indices[1]], points[indices[2]]);
      [...normal, ...points[indices[0]], ...points[indices[1]], ...points[indices[2]]].forEach(value => { view.setFloat32(offset, value, true); offset += 4; });
      view.setUint16(offset, 0, true);
      offset += 2;
    });
  });
  return { bytes: output, triangleCount };
}

  return Object.freeze({ buildVoxelModeOBJ, alignVoxelBytes, buildVoxelModeGLB, voxelModeGlbBytes, voxelModeChunkBytes, buildVoxelModeVOX, buildVoxelModeSTL });
});
