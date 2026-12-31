"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ik = require("../src/modules/voxel-inverse-kinematics.js");

const context = vm.createContext({ voxelAngle: degrees => degrees * Math.PI / 180 });
vm.runInContext(fs.readFileSync(path.join(__dirname, "../src/modules/renderer/editor/voxel-posing.js"), "utf8"), context);
vm.runInContext("globalThis.math = { point: (matrix, v) => ({ x: matrix[0]*v.x+matrix[4]*v.y+matrix[8]*v.z+matrix[12], y: matrix[1]*v.x+matrix[5]*v.y+matrix[9]*v.z+matrix[13], z: matrix[2]*v.x+matrix[6]*v.y+matrix[10]*v.z+matrix[14] }), multiply: voxelModeMatrixMultiply, inverse: voxelModeMatrixInverse, rotation: voxelModeMatrixRotation, translation: voxelModeMatrixTranslation, scale: voxelModeMatrixScale }", context);
const math = context.math;
const v = (x, y, z) => ({ x, y, z });
const distance = (a, b) => Math.hypot(a.x-b.x, a.y-b.y, a.z-b.z);
const near = (a, b, tolerance = 1e-6) => assert.ok(distance(a, b) < tolerance, `${JSON.stringify(a)} != ${JSON.stringify(b)}`);
function fixture(overrides = {}) {
  return { upperBase: math.translation(0,0,0), lowerRest: math.translation(0,5,0), upperRotation: v(0,0,0), lowerRotation: v(0,0,0), first: 5, second: 4, target: v(4,4,1), flip: false, ...overrides };
}
function endpoints(config, result) {
  const upper = math.multiply(config.upperBase, math.rotation(result.upperRotation));
  const lower = math.multiply(math.multiply(upper, config.lowerRest), math.rotation(result.lowerRotation));
  return [math.point(upper, v(0,0,0)), math.point(upper, v(0,config.first,0)), math.point(lower, v(0,config.second,0))];
}

// Reach tests
test("IK reaches a three dimensional target with unchanged lengths", () => {
  const config = fixture();
  const result = ik.solve(config, math);
  const [root, elbow, tip] = endpoints(config, result);
  near(tip, config.target);
  assert.ok(Math.abs(distance(root, elbow) - 5) < 1e-6);
  assert.ok(Math.abs(distance(elbow, tip) - 4) < 1e-6);
  assert.deepEqual(config.upperRotation, v(0,0,0));
  assert.deepEqual(config.lowerRotation, v(0,0,0));
});

test("IK handles folded, fully extended, opposite, and unreachable targets", () => {
  for (const target of [v(0,0,0), v(0,20,0), v(0,-20,0), v(0,0.3,0), v(0,9,0)]) {
    const config = fixture({ target });
    const result = ik.solve(config, math);
    const [root, elbow, tip] = endpoints(config, result);
    const length = distance(root, target);
    assert.ok(Math.abs(distance(root, tip) - Math.max(1, Math.min(9, length))) < 1e-6);
    assert.ok(Math.abs(distance(root, elbow) - 5) < 1e-6);
    assert.ok(Math.abs(distance(elbow, tip) - 4) < 1e-6);
    near(tip, result.reached);
  }
  const equal = fixture({ second: 5, target: v(0,0,0) });
  near(endpoints(equal, ik.solve(equal, math))[2], equal.target);
});

test("IK preserves bend direction and can flip it", () => {
  const config = fixture({ target: v(0,6,0), upperRotation: v(0,0,30) });
  const a = endpoints(config, ik.solve(config, math));
  const b = endpoints(config, ik.solve({ ...config, flip: true }, math));
  near(a[2], b[2]);
  assert.ok(a[1].x < -0.5 && b[1].x > 0.5);
});

// Transform tests
test("IK handles rolled rest bones, rotated poses and uniformly scaled ancestors", () => {
  const upperBase = math.multiply(math.translation(12,-4,7), math.multiply(math.rotation(v(18,45,-30)), math.scale(2,2,2)));
  const lowerRest = math.multiply(math.translation(0,5,0), math.rotation(v(45,20,90)));
  const config = fixture({ upperBase, lowerRest, upperRotation: v(80,22,45), lowerRotation: v(5,-60,20), target: math.point(upperBase,v(-4,3,2)) });
  const result = ik.solve(config, math);
  const [root, elbow, tip] = endpoints(config, result);
  near(tip, config.target);
  assert.ok(Math.abs(distance(root, elbow) - 10) < 1e-6);
  assert.ok(Math.abs(distance(elbow, tip) - 8) < 1e-6);
});

test("IK reaches targets across varied rest orientations and initial poses", () => {
  for (let i = 0; i < 160; i++) {
    const phase = i * 0.371;
    const config = fixture({
      upperBase: math.multiply(math.translation(11,7,-3), math.rotation(v(i*3,i*7,i*11))),
      lowerRest: math.multiply(math.translation(0,5,0), math.rotation(v(i*11,i*2,i*7))),
      upperRotation: v(i*13,i*17,i*19), lowerRotation: v(i*2,i*31,i*7),
      target: v(0,0,0)
    });
    config.target = math.point(config.upperBase,v(5*Math.cos(phase), 3*Math.sin(phase), 2*Math.cos(phase*2)));
    const result = ik.solve(config,math);
    near(endpoints(config,result)[2], config.target, 1e-5);
  }
});

test("IK rejects invalid targets and zero length bones", () => {
  assert.equal(ik.solve(fixture({ target: v(NaN,0,0) }), math), null);
  assert.equal(ik.solve(fixture({ first: 0 }), math), null);
});

// Renderer integration
test("IK controls commit actual bone poses through the existing history path", () => {
  const fields = new Map();
  for (const name of ["bone","x","y","z","flip","current","apply","status","foot","save","remove","export-status","mode"]) {
    fields.set("voxel-ik-"+name, {
      value: "", checked: false, disabled: false, textContent: "", dataset: {}, children: [],
      get valueAsNumber() { return this.value === "" ? NaN : Number(this.value); },
      replaceChildren() { this.children = []; this.value = ""; },
      appendChild(option) { this.children.push(option); }
    });
  }
  const field = name => fields.get("voxel-ik-"+name);
  const upper = { id:"upper", partId:"a", name:"Upper Arm", headJointId:"start", tailJointId:"middle", parentBoneId:"" };
  const lower = { id:"lower", partId:"b", name:"Forearm", headJointId:"middle", tailJointId:"end", parentBoneId:"upper" };
  const joints = [{id:"start",position:v(10,10,10)}, {id:"middle",position:v(10,15,10)}, {id:"end",position:v(10,19,10)}];
  const parts = ["a","b","other"].map(id => ({ id, rotation:v(0,0,0), translation:v(0,0,0), scale:v(1,1,1) }));
  const model = { armature:{bones:[upper,lower],joints,activeBoneId:"lower"}, parts, cubes:[{x:10,y:11,z:10}], rigVisible:false, rigPreview:false };
  const history = require("../src/modules/voxel-pose-history.js");
  const entries = [];
  const saved = [];
  const snapshots = [];
  const lookup = (values, id) => values.find(value => value.id === id) || null;
  const renderer = vm.createContext({
    voxelAngle: degrees => degrees*Math.PI/180,
    document:{getElementById:id=>fields.get(id),createElement:()=>({})},
    voxelModel:()=>model, voxelModeArmatureBones:()=>model.armature.bones,
    voxelModeBoneById:id=>lookup(model.armature.bones,id), voxelModePartById:id=>lookup(parts,id),
    voxelModeBoneJoint:id=>lookup(joints,id), voxelModeBoneDraw:{active:false},
    voxelModeBoneEdit:{}, voxelModeBindPaint:{}, voxelModeWeightPaint:{},
    voxelModeRigShowInput:null, voxelModeRigPreviewInput:null, voxelModePartList:null,
    voxelModeAnimationPlaying:false, updateVoxelModeBoneControls:()=>{}, voxelModePreviewDirty:false,
    PixelBugVoxelInverseKinematics:ik, PixelBugVoxelPoseHistory:history,
    pushVoxelModePoseHistory:before=>entries.push({before,after:history.capture(model)}),
    cloneVoxelModeModel:()=>structuredClone(model),
    pushVoxelModeSnapshotHistory:before=>snapshots.push({before,after:structuredClone(model)}),
    drawVoxelModeSlice:()=>{}, drawVoxelModePreview:()=>{}, saveLocal:()=>saved.push(history.capture(model)), setStatus:()=>{}
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../src/modules/renderer/editor/voxel-posing.js"),"utf8"),renderer);
  vm.runInContext("bindVoxelModeIkControls(); updateVoxelModeIkControls();",renderer);
  assert.equal(field("bone").value,"lower");
  assert.deepEqual(["x","y","z"].map(axis=>Number(field(axis).value)),[10,19,10]);
  const before = structuredClone(model);
  field("x").value = "14"; field("y").value = "14"; field("z").value = "12";
  field("apply").onclick();
  const tip = () => vm.runInContext('voxelModeBoneTransformPoint({x:10,y:19,z:10},"lower",true)',renderer);
  near(tip(), v(14,14,12));
  assert.equal(entries.length,1);
  assert.equal(saved.length,1);
  assert.equal(model.rigPreview,true);
  assert.deepEqual(model.cubes,before.cubes);
  assert.deepEqual(model.armature.joints,before.armature.joints);
  assert.deepEqual(parts[2],before.parts[2]);
  history.restore(model,entries[0].before);
  vm.runInContext("invalidateVoxelModePosePreview(); updateVoxelModeIkControls();",renderer);
  near(tip(),v(10,19,10));
  history.restore(model,entries[0].after);
  vm.runInContext("invalidateVoxelModePosePreview(); updateVoxelModeIkControls();",renderer);
  near(tip(),v(14,14,12));
  parts[1].locked = true;
  vm.runInContext("updateVoxelModeIkControls()",renderer);
  assert.equal(field("apply").disabled,true);
  field("apply").onclick();
  assert.equal(entries.length,1);
  assert.match(field("status").textContent,/Unlock/);
  parts[1].locked = false;
  parts[0].scale.x = 2;
  vm.runInContext("updateVoxelModeIkControls()",renderer);
  assert.equal(field("apply").disabled,true);
  assert.match(field("status").textContent,/scales/);
  parts[0].scale.x = 1;
  vm.runInContext("updateVoxelModeIkControls()",renderer);
  field("x").value = "15"; field("y").value = "15"; field("z").value = "11";
  field("save").onclick();
  near(tip(),v(15,15,11));
  assert.equal(model.armature.ikChains.length,1);
  assert.equal(model.armature.ikChains[0].endBoneId,"lower");
  near(model.armature.ikChains[0].target,v(15,15,11));
  assert.equal(snapshots.length,1);
  assert.equal(entries.length,1);
  vm.runInContext("updateVoxelModeIkControls()",renderer);
  const livePose = history.capture(model);
  field("mode").onclick();
  assert.equal(model.armature.ikChains[0].enabled,false);
  near(tip(),v(15,15,11));
  assert.equal(field("mode").textContent,"Switch to IK");
  parts[0].rotation.z += 20;
  vm.runInContext("invalidateVoxelModePosePreview(); solveVoxelModeSavedIk();",renderer);
  const fkTip = tip();
  assert.ok(distance(fkTip,v(15,15,11))>0.5);
  field("mode").onclick();
  assert.notEqual(model.armature.ikChains[0].enabled,false);
  near(tip(),fkTip);
  assert.equal(entries.length,3);
  history.restore(model,livePose);
  vm.runInContext("invalidateVoxelModePosePreview(); updateVoxelModeIkControls();",renderer);
  field("remove").onclick();
  assert.equal(model.armature.ikChains.length,0);
  assert.equal(snapshots.length,2);
  near(tip(),v(15,15,11));
  for (const id of ["status","save","clear","x","x-min","x-max","y","y-min","y-max","z","z-min","z-max"]) {
    fields.set("voxel-limit-"+id,{value:"", checked:false, textContent:"", get valueAsNumber(){return this.value===""?NaN:Number(this.value);}});
  }
  renderer.voxelModeQuickPoseBoneSelect = {value:"lower"};
  vm.runInContext("bindVoxelModeIkControls()",renderer);
  fields.get("voxel-limit-x").checked = true;
  fields.get("voxel-limit-x-min").value = "25";
  fields.get("voxel-limit-x-max").value = "10";
  fields.get("voxel-limit-save").onclick();
  assert.equal(lower.rotationLimits,undefined);
  assert.match(fields.get("voxel-limit-status").textContent,/valid/);
  fields.get("voxel-limit-x-min").value = "5";
  fields.get("voxel-limit-save").onclick();
  assert.equal(lower.rotationLimits.x.min,5);
  assert.equal(lower.rotationLimits.x.max,10);
  assert.ok(parts[1].rotation.x>=5 && parts[1].rotation.x<=10);
  assert.equal(snapshots.length,3);
  fields.get("voxel-limit-clear").onclick();
  assert.equal(lower.rotationLimits,undefined);
  assert.equal(snapshots.length,4);
});

// Viewport posing
test("grabbing the sample root bends both knees while planted feet and rest joints stay fixed", () => {
  const { character, exporter } = require("./fixtures/voxel-ik-character.cjs");
  const model = character();
  const history = require("../src/modules/voxel-pose-history.js");
  const before = history.capture(model);
  const restJoints = JSON.stringify(model.armature.joints);
  const restCubes = JSON.stringify(model.cubes);
  const lookup = (items, id) => items.find(item => item.id === id) || null;
  const renderer = vm.createContext({
    voxelAngle: d => d*Math.PI/180, voxelModel:()=>model,
    voxelModeArmatureBones:()=>model.armature.bones,
    voxelModeBoneById:id=>lookup(model.armature.bones,id),
    voxelModePartById:id=>lookup(model.parts,id),
    voxelModeBoneJoint:id=>lookup(model.armature.joints,id),
    PixelBugVoxelInverseKinematics:ik, voxelModePreviewDirty:false
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../src/modules/renderer/editor/voxel-posing.js"),"utf8"),renderer);
  const run = code => vm.runInContext(code,renderer);
  const posed = (id, jointId) => run(`voxelModeBoneTransformPoint(voxelModeBoneJoint("${jointId}").position,"${id}",true)`);
  const root = lookup(model.armature.bones,"bone-root");
  const initialHead = posed(root.id,root.headJointId);
  const initialKnees = model.armature.ikChains.map(chain => {
    const bone = lookup(model.armature.bones,chain.upperBoneId);
    return posed(bone.id,bone.tailJointId);
  });
  run('voxelModePoseGrab("bone-root",{x:0,y:0,z:0},voxelModePoseGrabBase("bone-root"),{x:0,y:3,z:0})');
  near(posed(root.id,root.headJointId), v(initialHead.x,initialHead.y+3,initialHead.z));
  for (const [index,chain] of model.armature.ikChains.entries()) {
    const shin = lookup(model.armature.bones,chain.endBoneId);
    const thigh = lookup(model.armature.bones,chain.upperBoneId);
    const foot = lookup(model.armature.bones,chain.footBoneId);
    near(posed(shin.id,shin.tailJointId),chain.target);
    near(posed(foot.id,foot.tailJointId),lookup(model.armature.joints,foot.tailJointId).position);
    assert.ok(distance(initialKnees[index],posed(thigh.id,thigh.tailJointId))>1);
  }
  const chain = model.armature.ikChains[0];
  chain.target = {...chain.target,x:chain.target.x+1};
  run("solveVoxelModeSavedIk()");
  const shin = lookup(model.armature.bones,chain.endBoneId);
  near(posed(shin.id,shin.tailJointId),chain.target);
  const thigh = lookup(model.armature.bones,chain.upperBoneId);
  const knee = posed(thigh.id,thigh.tailJointId);
  chain.pole = {...chain.pole,z:-12};
  run("solveVoxelModeSavedIk()");
  near(posed(shin.id,shin.tailJointId),chain.target);
  assert.ok(distance(knee,posed(thigh.id,thigh.tailJointId))>2);
  assert.equal(JSON.stringify(model.armature.joints),restJoints);
  assert.equal(JSON.stringify(model.cubes),restCubes);
  assert.ok(exporter(model).buildVoxelModeBlenderScript().script.includes("IK"));
  const after = history.capture(model);
  history.restore(model,before);
  assert.equal(JSON.stringify(history.capture(model)),JSON.stringify(before));
  history.restore(model,after);
  assert.equal(JSON.stringify(history.capture(model)),JSON.stringify(after));
});

test("viewport pointer dragging creates a single undo entry and cancels safely", () => {
  const { character } = require("./fixtures/voxel-ik-character.cjs");
  const model = character(), history = require("../src/modules/voxel-pose-history.js");
  const lookup = (items,id) => items.find(item=>item.id===id) || null;
  const before = history.capture(model), entries = [];
  let hit = {type:"rig-bone",handle:{boneId:"bone-root",start:{x:80,y:60}}};
  const projection = vm.createContext({
    voxelModel:()=>model, voxelModeCameraAngles:()=>({yaw:0,pitch:0}),
    voxelModePreviewCornerBounds:()=>({}), voxelModePreviewTransform:()=>({}),
    voxelModeIsoPoint:(x,y,z)=>({x:x*10,y:y*10}), voxelModeScreenPoints:points=>points,
    voxelModePreviewPoint:event=>({x:event.clientX,y:event.clientY})
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../src/modules/renderer/editor/voxel-armature.js"),"utf8"),projection);
  const drag = vm.runInContext("({voxelModePoseDragFrame,voxelModePoseDragDelta,voxelModeProjectedWorldPoint})",projection);
  const renderer = vm.createContext({
    ...drag, voxelAngle:d=>d*Math.PI/180, voxelModel:()=>model,
    voxelModeArmatureBones:()=>model.armature.bones, voxelModeArmature:()=>model.armature,
    voxelModeBoneById:id=>lookup(model.armature.bones,id), voxelModePartById:id=>lookup(model.parts,id),
    voxelModeBoneJoint:id=>lookup(model.armature.joints,id), voxelModeBoneDraw:{active:false},
    voxelModeBoneEdit:{active:false},voxelModeBindPaint:{active:false},voxelModeWeightPaint:{active:false},
    voxelModeScreen:true,voxelModePanel:null,voxelModeAnimationPlaying:false,
    voxelModePoseModeActive:()=>true, voxelModePreviewHit:()=>hit,
    voxelModePreviewPoint:event=>({x:event.clientX,y:event.clientY}),
    voxelModePreviewCanvas:{setPointerCapture(){},hasPointerCapture:()=>false,classList:{remove(){}}},
    voxelModePreviewHover:null,voxelModePoseFastPreview:false,voxelModePreviewDirty:false,voxelModeStrokeChanged:false,
    voxelModeQuickPoseBoneSelect:null,voxelModeRigShowInput:null,voxelModeRigPreviewInput:null,
    resetVoxelPreviewStabilizePointer(){},voxelModeSelectArmaturePoint(){},updateVoxelModeBoneControls(){},
    scheduleVoxelModePreviewDraw(){},clearVoxelModePreviewSchedule(){},setStatus(){},saveLocal(){},
    PixelBugVoxelInverseKinematics:ik,PixelBugVoxelPoseHistory:history,PixelBugVoxelRigTools:require("../src/modules/voxel-rig-tools.js"),
    voxelModePartRotateXInput:null,voxelModePartRotateYInput:null,voxelModePartRotateZInput:null,
    pushVoxelModePoseHistory:previous=>entries.push({before:previous,after:history.capture(model)}),
    document:{getElementById:id=>id==="voxel-pose-grab-axis"?{value:"y"}:null}
  });
  for (const module of ["voxel-posing","voxel-interaction"]) vm.runInContext(fs.readFileSync(path.join(__dirname,`../src/modules/renderer/editor/${module}.js`),"utf8"),renderer);
  const pointer = (method,x,y,type) => {
    renderer.event = {button:0,pointerId:1,clientX:x,clientY:y,type,preventDefault(){}};
    vm.runInContext(method+"VoxelModePreviewInteraction(event)",renderer);
  };
  pointer("begin",80,85,"pointerdown");
  pointer("move",80,95,"pointermove");
  pointer("move",80,115,"pointermove");
  assert.equal(entries.length,0);
  pointer("end",80,115,"pointerup");
  assert.equal(entries.length,1);
  const rooted = history.capture(model);
  assert.ok(history.changed(before,rooted));
  const chain = model.armature.ikChains[0];
  hit = {type:"ik-control",handle:{endBoneId:chain.endBoneId,kind:"target",world:{...chain.target}}};
  pointer("begin",50,230,"pointerdown");
  pointer("move",50,220,"pointermove");
  assert.ok(history.changed(rooted,history.capture(model)));
  pointer("end",50,220,"pointercancel");
  assert.equal(entries.length,1);
  assert.equal(JSON.stringify(history.capture(model)),JSON.stringify(rooted));
  hit = {type:"pose-gizmo",handle:{mode:"move",boneId:"bone-root",axis:"x",world:{x:8,y:9,z:4}}};
  pointer("begin",126,90,"pointerdown");
  pointer("move",136,90,"pointermove");
  pointer("end",136,90,"pointerup");
  assert.equal(entries.length,2);
  const afterArrow=history.capture(model);
  const head=vm.runInContext('voxelModeBoneTransformPoint({x:8,y:6,z:4},"bone-root",true)',renderer);
  near(head,v(9,9,4));
  hit = {type:"pose-gizmo",handle:{mode:"rotate",boneId:"bone-root",axis:"z",center:{x:100,y:100},u:{x:40,y:0},v:{x:0,y:40},tangent:{x:0,y:40}}};
  pointer("begin",140,100,"pointerdown");
  pointer("move",100+40*Math.cos(Math.PI/6),120,"pointermove");
  assert.ok(Math.abs(lookup(model.parts,"root").rotation.z-30)<1e-5);
  pointer("end",100+40*Math.cos(Math.PI/6),120,"pointercancel");
  assert.equal(entries.length,2);
  assert.equal(JSON.stringify(history.capture(model)),JSON.stringify(afterArrow));
});


// Bounded rotations
test("locked and limited local axes stay within their ranges for unreachable targets", () => {
  const config = fixture({target:v(4,2,0), upperLimits:{x:{min:0,max:0},z:{min:-20,max:20}}, lowerLimits:{x:{min:0,max:0},z:{min:0,max:30}}});
  const result = ik.solve(config,math);
  assert.equal(result.upperRotation.x,0);
  assert.equal(result.lowerRotation.x,0);
  assert.ok(result.upperRotation.z>=-20 && result.upperRotation.z<=20);
  assert.ok(result.lowerRotation.z>=0 && result.lowerRotation.z<=30);
  const [root,knee,tip] = endpoints(config,result);
  near(tip,result.reached);
  assert.ok(Math.abs(distance(root,knee)-5)<1e-6);
  assert.ok(Math.abs(distance(knee,tip)-4)<1e-6);
  assert.ok(result.error>0.1);
});

test("planar hinge limits still allow reachable targets", () => {
  const lock = {min:0,max:0};
  const config = fixture({target:v(-4,6,0),poleTarget:v(-5,1,0),upperLimits:{x:lock,y:lock,z:{min:-90,max:90}},lowerLimits:{x:lock,y:lock,z:{min:-120,max:120}}});
  const result = ik.solve(config,math);
  near(result.reached,config.target,0.015);
  assert.equal(result.upperRotation.x,0);
  assert.equal(result.lowerRotation.y,0);
});
