"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Geometry = require("../src/modules/renderer/voxel-mesh-geometry");
const Formats = require("../src/modules/renderer/voxel-mesh-formats");
const Rig = require("../src/modules/renderer/voxel-rig-export");
const { hexToRgb, bytesToBase64 } = require("../src/modules/renderer/export-codecs");
const weighting = require("../src/modules/voxel-weighting");

const cube = (x, color = "#ff0000") => ({ x, y: 0, z: 0, color, material: "matte", partId: "part-root", boneId: "bone-1" });
function fixture() {
  const cubes = [cube(0), cube(1)];
  const parts = [{ id: "part-root", name: "Root" }];
  const model = { width: 2, height: 1, depth: 1, origin: { x: 0, y: 0, z: 0 }, deformationMode: "smooth", sourceId: "fixture" };
  const faces = () => cubes.map(cube => ({ cube, faceName: "top" }));
  const geometry = Geometry.create({ voxelModeSurfaceFaceDescriptors: faces, voxelModeParts: () => parts, voxelModel: () => model, voxelModeBoneById: () => null, voxelModePartTransformPoint: p => p });
  const formats = Formats.create({ ...geometry, hexToRgb, syncVoxelModelFromMap: () => {}, voxelModeSurfaceFaceDescriptors: faces, voxelModel: () => model, voxelModeSortedCubes: () => cubes });
  return { cubes, parts, model, geometry, formats };
}

test("mesh modules load before the renderer entry point", () => {
  const html = fs.readFileSync(path.join(__dirname, "../src/index.html"), "utf8");
  const entry = html.indexOf('<script src="./renderer.js"></script>');
  for (const name of ["voxel-mesh-geometry", "voxel-mesh-formats", "voxel-rig-export"]) {
    const index = html.indexOf(`<script src="./modules/renderer/${name}.js"></script>`);
    assert.ok(index >= 0 && index < entry);
  }
});

test("adjacent faces merge while material boundaries remain separate", () => {
  const { cubes, geometry } = fixture();
  const merged = geometry.voxelModeGreedyQuads();
  assert.equal(merged.length, 1);
  assert.equal(merged[0].width, 2);
  assert.equal(merged[0].height, 1);
  cubes[1].material = "glass";
  assert.equal(geometry.voxelModeGreedyQuads().length, 2);
  const packed = geometry.packVoxelModeCubes(cubes);
  assert.deepEqual(Array.from(packed.payload.positions), [0, 0, 0, 1, 0, 0]);
  assert.deepEqual(packed.payload.materials, ["matte", "glass"]);
  assert.equal(packed.transfer.length, 5);
});

test("mesh encoders preserve headers and geometry counts", () => {
  const { formats } = fixture();
  const obj = formats.buildVoxelModeOBJ();
  assert.equal(obj.quadCount, 1);
  assert.equal(obj.vertexCount, 4);
  assert.match(obj.obj, /^mtllib pixel-bug-voxel-model.mtl/);
  assert.match(obj.mtl, /Kd 1\.0000 0\.0000 0\.0000/);
  const stl = formats.buildVoxelModeSTL();
  assert.equal(stl.triangleCount, 2);
  assert.equal(stl.bytes.length, 184);
  assert.equal(new DataView(stl.bytes.buffer).getUint32(80, true), 2);
  const glb = formats.buildVoxelModeGLB();
  const view = new DataView(glb.bytes.buffer);
  assert.equal(view.getUint32(0, true), 0x46546c67);
  assert.equal(view.getUint32(8, true), glb.bytes.length);
  const data = JSON.parse(new TextDecoder().decode(glb.bytes.slice(20, 20 + view.getUint32(12, true))));
  assert.equal(data.accessors[0].count, 6);
  const vox = formats.buildVoxelModeVOX();
  assert.equal(new TextDecoder().decode(vox.slice(0, 4)), "VOX ");
  assert.equal(new DataView(vox.buffer).getUint32(8 + 12 + 24 + 12, true), 2);
});

test("rig export preserves partial manual weight and script payload", () => {
  const { cubes, parts, model, geometry } = fixture();
  const joints = [{ id: "head", position: { x: 0, y: 0, z: 0 } }, { id: "tail", position: { x: 0, y: 1, z: 0 } }];
  const bone = { id: "bone-1", name: "Root", partId: "part-root", headJointId: "head", tailJointId: "tail", deform: true };
  cubes[0].weights = [{ boneId: bone.id, weight: 0.5 }];
  const map = new Map(cubes.map(c => [`${c.x},${c.y},${c.z}`, c]));
  const rig = Rig.create({ ...geometry, voxelModeCleanPartName: name => name, voxelModeParts: () => parts, voxelModeArmatureBones: () => [bone], voxelModeMap: () => map, voxelModeBoneByPartId: () => bone, voxelModeKey: (x,y,z) => `${x},${y},${z}`, voxelModel: () => model, VoxelWeighting: weighting, isHexColor: s => /^#[0-9a-f]{6}$/i.test(s), hexToRgb, voxelModeArmature: () => ({ name: "Rig", joints, bones: [bone] }), voxelModeSortedCubes: () => cubes, VOXEL_MODE_MATERIALS: ["matte"], voxelModeCubeInfluences: c => c.weights || [{ boneId: bone.id, weight: 1 }], voxelModeBoneById: () => bone, bytesToBase64 });
  const result = rig.buildVoxelModeBlenderScript();
  assert.equal(result.payload.cubes.length, 2);
  assert.deepEqual(result.payload.cubes[0][5], [[0, 0.5]]);
  const encoded = result.script.match(/PAYLOAD = \(\n([\s\S]*?)\n\)/)[1].replace(/["\s]/g, "");
  assert.deepEqual(JSON.parse(Buffer.from(encoded, "base64").toString()), JSON.parse(JSON.stringify(result.payload)));
  assert.equal(rig.voxelModeRigCubeQuads().length, 12);
});
