"use strict";

(function attach(root, factory) {
  const api = Object.freeze({ create: factory });
  if (root) root.PixelBugVoxelMeshGeometry = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createVoxelMeshGeometry(dependencies = {}) {
  const { voxelModeSurfaceFaceDescriptors, voxelModeParts, voxelModel, voxelModeBoneById, voxelModeBoneTransformPoint, voxelModePartTransformPoint } = dependencies;

function appendVoxelModeGreedyQuads(group, quads) {
  const cells = Array.from(group.cells, key => key.split(",").map(Number)).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const remaining = new Set(group.cells);
  for (const [u, v] of cells) {
    if (!remaining.has(`${u},${v}`)) continue;
    let width = 1;
    while (remaining.has(`${u + width},${v}`)) width++;
    let height = 1;
    while (true) {
      let complete = true;
      for (let du = 0; du < width; du++) {
        if (!remaining.has(`${u + du},${v + height}`)) {
          complete = false;
          break;
        }
      }
      if (!complete) break;
      height++;
    }
    for (let dv = 0; dv < height; dv++) for (let du = 0; du < width; du++) remaining.delete(`${u + du},${v + dv}`);
    quads.push({ faceName: group.faceName, plane: group.plane, u, v, width, height, color: group.color, material: group.material, partId: group.partId, boneId: group.boneId });
  }
}

function voxelModeGreedyQuads() {
  const groups = new Map();
  const mapping = {
    top: cube => ({ plane: cube.y + 1, u: cube.x, v: cube.z }),
    bottom: cube => ({ plane: cube.y, u: cube.x, v: cube.z }),
    front: cube => ({ plane: cube.z + 1, u: cube.x, v: cube.y }),
    back: cube => ({ plane: cube.z, u: cube.x, v: cube.y }),
    right: cube => ({ plane: cube.x + 1, u: cube.z, v: cube.y }),
    left: cube => ({ plane: cube.x, u: cube.z, v: cube.y })
  };
  voxelModeSurfaceFaceDescriptors().forEach(({ cube, faceName }) => {
    const cell = mapping[faceName](cube);
    const material = cube.material || "matte";
    const partId = cube.partId || voxelModeParts()[0].id;
    const boneId = cube.boneId || "";
    const key = `${faceName}|${cell.plane}|${cube.color}|${material}|${partId}|${boneId}`;
    if (!groups.has(key)) groups.set(key, { faceName, plane: cell.plane, color: cube.color, material, partId, boneId, cells: new Set() });
    groups.get(key).cells.add(`${cell.u},${cell.v}`);
  });
  const quads = [];
  groups.forEach(group => appendVoxelModeGreedyQuads(group, quads));
  return quads;
}

function packVoxelModeCubes(cubes) {
  const positions = new Int32Array(cubes.length * 3);
  const colorIndices = new Uint32Array(cubes.length);
  const materialIndices = new Uint32Array(cubes.length);
  const partIndices = new Uint32Array(cubes.length);
  const boneIndices = new Uint32Array(cubes.length);
  const dictionaries = [[], [], [], []];
  const maps = dictionaries.map(() => new Map());
  const indexValue = (group, value) => {
    const text = String(value || "");
    if (maps[group].has(text)) return maps[group].get(text);
    const index = dictionaries[group].length;
    dictionaries[group].push(text);
    maps[group].set(text, index);
    return index;
  };
  cubes.forEach((cube, index) => {
    positions[index * 3] = Number(cube.x) || 0;
    positions[index * 3 + 1] = Number(cube.y) || 0;
    positions[index * 3 + 2] = Number(cube.z) || 0;
    colorIndices[index] = indexValue(0, cube.color || "#000000");
    materialIndices[index] = indexValue(1, cube.material || "matte");
    partIndices[index] = indexValue(2, cube.partId || "part-root");
    boneIndices[index] = indexValue(3, cube.boneId || "");
  });
  const transfer = [positions.buffer, colorIndices.buffer, materialIndices.buffer, partIndices.buffer, boneIndices.buffer];
  return { payload: { positions, colorIndices, materialIndices, partIndices, boneIndices, colors: dictionaries[0], materials: dictionaries[1], parts: dictionaries[2], bones: dictionaries[3] }, transfer };
}

function voxelModeQuadEditorPoints(quad) {
  const u0 = quad.u;
  const u1 = quad.u + quad.width;
  const v0 = quad.v;
  const v1 = quad.v + quad.height;
  const p = quad.plane;
  const points = {
    top: [[u0,p,v0],[u0,p,v1],[u1,p,v1],[u1,p,v0]],
    bottom: [[u0,p,v0],[u1,p,v0],[u1,p,v1],[u0,p,v1]],
    front: [[u0,v0,p],[u1,v0,p],[u1,v1,p],[u0,v1,p]],
    back: [[u0,v0,p],[u0,v1,p],[u1,v1,p],[u1,v0,p]],
    right: [[p,v0,u0],[p,v1,u0],[p,v1,u1],[p,v0,u1]],
    left: [[p,v0,u0],[p,v0,u1],[p,v1,u1],[p,v1,u0]]
  };
  return points[quad.faceName];
}

function voxelModeQuadExportPoints(quad, applyPose = true) {
  const model = voxelModel();
  return voxelModeQuadEditorPoints(quad).map(point => {
    const source = { x: point[0], y: point[1], z: point[2] };
    const posed = applyPose ? (voxelModeBoneById(quad.boneId) ? voxelModeBoneTransformPoint(source, quad.boneId, model.rigPreview !== false) : voxelModePartTransformPoint(source, quad.partId, model.rigPreview !== false)) : source;
    return [posed.x, model.height - posed.y, posed.z];
  }).reverse();
}

function voxelModeTriangleNormal(a, b, c) {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const cross = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
  const length = Math.hypot(cross[0], cross[1], cross[2]) || 1;
  return cross.map(value => value / length);
}

function voxelModeMaterialName(colorValue, material) {
  return `mat_${String(material || "matte").replace(/[^a-z0-9_-]/gi, "")}_${colorValue.slice(1)}`;
}

  return Object.freeze({ appendVoxelModeGreedyQuads, voxelModeGreedyQuads, packVoxelModeCubes, voxelModeQuadEditorPoints, voxelModeQuadExportPoints, voxelModeTriangleNormal, voxelModeMaterialName });
});
