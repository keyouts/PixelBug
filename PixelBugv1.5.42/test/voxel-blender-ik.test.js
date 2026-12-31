"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { character, exporter, project, schema } = require("./fixtures/voxel-ik-character.cjs");
const Package = require("../src/modules/project-package.js");

// Project persistence
test("saved Blender IK chains survive project roundtrip with independent targets and feet", () => {
  const model = character();
  const loaded = schema.normalizeVoxelModel(Package.parse(project(model)).voxelModel);
  assert.equal(loaded.armature.ikChains.length,2);
  assert.deepEqual(loaded.armature.ikChains,model.armature.ikChains);
  assert.equal(loaded.armature.bones.length,9);
  assert.ok(loaded.cubes.length>0);
});

test("invalid, overlapping and reparented saved IK chains are discarded", () => {
  const model = character(), chain = model.armature.ikChains[0];
  model.armature.ikChains.push({...chain},{...chain,endBoneId:"missing"},{...chain,target:{x:NaN,y:1,z:2}});
  assert.equal(schema.normalizeVoxelModel(model).armature.ikChains.length,2);
  model.parts.find(part=>part.id==="shin-l").parentId="root";
  const loaded=schema.normalizeVoxelModel(model);
  assert.equal(loaded.armature.ikChains.length,1);
  assert.equal(loaded.armature.ikChains[0].endBoneId,"bone-shin-r");
});

// Export payload
test("Bendybones export converts targets and preserves live chains and pose transforms", () => {
  const model=character();
  model.parts[0].translation.y=1;
  for (const mode of ["surface","cubes"]) {
    const result=exporter(model).buildVoxelModeBlenderScript(mode);
    assert.equal(result.payload.ikChains.length,2);
    assert.deepEqual(result.payload.ikChains[0].target,[5,-4,1]);
    assert.deepEqual(result.payload.ikChains[0].pole,[5,-12,7]);
    assert.equal(result.payload.poseSkin.length,9);
    assert.ok(result.payload.poseSkin.some(item=>item.id==="bone-root" && Math.abs(item.matrix[13]-1)<1e-6));
    assert.match(result.script,/constraint.chain_count = 2/);
    assert.match(result.script,/constraint.use_stretch = False/);
    assert.match(result.script,/bbone_segments = 4/);
    assert.match(result.script,/COPY_ROTATION/);
  }
});

test("ordinary rigs export without IK controls or captured pose matrices", () => {
  const model=character();
  model.armature.ikChains=[];
  const payload=exporter(model).buildVoxelModeBlenderScript().payload;
  assert.deepEqual(payload.ikChains,[]);
  assert.deepEqual(payload.poseSkin,[]);
});

test("joint limits and FK mode survive saves and export with reflected local axes", () => {
  const model = character();
  model.armature.ikChains[0].enabled = false;
  const shin = model.armature.bones.find(bone=>bone.id==="bone-shin-l");
  shin.rotationLimits = {x:{min:-20,max:60},z:{min:0,max:40},y:{min:40,max:-40}};
  const loaded = schema.normalizeVoxelModel(Package.parse(project(model)).voxelModel);
  assert.equal(loaded.armature.ikChains[0].enabled,false);
  assert.deepEqual(loaded.armature.bones.find(bone=>bone.id===shin.id).rotationLimits,{x:{min:-20,max:60},z:{min:0,max:40}});
  const payload = exporter(loaded).buildVoxelModeBlenderScript().payload;
  assert.equal(payload.ikChains[0].enabled,false);
  const item = payload.bones.find(bone=>bone.id===shin.id);
  assert.deepEqual(item.rotationLimits,{x:{min:-20,max:60},z:{min:-40,max:-0}});
  assert.ok(Math.abs(Math.hypot(...item.limitZ)-1)<1e-6);
});
