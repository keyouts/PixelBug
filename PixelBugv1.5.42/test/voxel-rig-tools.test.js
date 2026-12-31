"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const rig = require("../src/modules/voxel-rig-tools.js");
const ik = require("../src/modules/voxel-inverse-kinematics.js");
const history = require("../src/modules/voxel-pose-history.js");
const {character,exporter,schema}=require("./fixtures/voxel-ik-character.cjs");

const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const near=(a,b,tolerance=1e-5)=>assert.ok(dist(a,b)<tolerance,JSON.stringify({a,b}));
const v=(x,y,z)=>({x,y,z});
const lookup=(items,id)=>items.find(item=>item.id===id);

function harness(model, selectedId="bone-root") {
  const entries=[], snapshots=[];
  const ctx=vm.createContext({
    voxelAngle:d=>d*Math.PI/180,voxelModel:()=>model,voxelModeArmatureBones:()=>model.armature.bones,
    voxelModeArmature:()=>model.armature,voxelModeSelectedBone:()=>lookup(model.armature.bones,selectedId),
    voxelModeBoneById:id=>lookup(model.armature.bones,id),voxelModePartById:id=>lookup(model.parts,id),
    voxelModeBoneJoint:id=>lookup(model.armature.joints,id),PixelBugVoxelInverseKinematics:ik,PixelBugVoxelRigTools:rig,PixelBugVoxelPoseHistory:history,
    voxelModePreviewDirty:false,voxelModeAnimationPlaying:false,voxelModeBoneDraw:{active:false},voxelModeBoneEdit:{active:false},
    voxelModeBindPaint:{active:false},voxelModeWeightPaint:{active:false},voxelModeRigShowInput:null,voxelModeRigPreviewInput:null,
    voxelModeQuickPoseBoneSelect:null,updateVoxelModeBoneControls(){},renderVoxelMode(){},saveLocal(){},setStatus(){},
    invalidateVoxelModePreviewBlocks(){},cloneVoxelModeModel:()=>structuredClone(model),normalizeVoxelArmature:schema.normalizeVoxelArmature,
    pushVoxelModeSnapshotHistory:before=>snapshots.push({before,after:structuredClone(model)}),
    pushVoxelModePoseHistory:before=>entries.push({before,after:history.capture(model)}),document:{getElementById:()=>null}
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../src/modules/renderer/editor/voxel-posing.js"),"utf8"),ctx);
  const run=code=>vm.runInContext(code,ctx);
  const posed=(id,jointId)=>run(`voxelModeBoneTransformPoint(voxelModeBoneJoint("${jointId}").position,"${id}",true)`);
  return {run,posed,entries,snapshots};
}

// Mirrored branches
test("a mirrored branch retains hierarchy, roll, joint lengths and IK without duplicating voxels",()=>{
  const model=character();
  const onlyLeft=model.parts.filter(part=>!part.id.endsWith("-r"));
  model.parts=onlyLeft;
  model.cubes=model.cubes.filter(cube=>onlyLeft.some(part=>part.id===cube.partId));
  model.armature=schema.normalizeVoxelArmature(model.armature,model.parts,model.width,model.height,model.depth,model.activePartId);
  const original=structuredClone(model);
  lookup(model.armature.bones,"bone-thigh-l").roll=27;
  const {run,snapshots}=harness(model,"bone-hip-l");
  run("mirrorVoxelModeBranch()");
  assert.equal(snapshots.length,1);
  assert.equal(model.armature.bones.length,9);
  assert.equal(model.armature.ikChains.length,2);
  assert.deepEqual(model.cubes,original.cubes);
  const left=lookup(model.armature.bones,"bone-thigh-l"),right=model.armature.bones.find(b=>b.name==="Thigh.R");
  assert.ok(right);
  const l=lookup(model.armature.joints,left.tailJointId).position,r=lookup(model.armature.joints,right.tailJointId).position;
  near(r,v(model.width-l.x,l.y,l.z));
  assert.ok(Math.abs(right.roll+27)<1e-5);
  const leftChain=model.armature.ikChains[0],rightChain=model.armature.ikChains[1];
  near(rightChain.target,v(model.width-leftChain.target.x,leftChain.target.y,leftChain.target.z));
  const exported=exporter(model).buildVoxelModeBlenderScript().payload;
  assert.equal(exported.ikChains.length,2);
  assert.equal(schema.normalizeVoxelModel(model).armature.ikChains.length,2);
  assert.equal(snapshots[0].before.parts.length,5);
});

test("existing counterparts, center branches and locked parts are refused without mutation",()=>{
  const model=character(),before=JSON.stringify(model);
  assert.match(rig.mirrorBranch(model,"bone-hip-l").reason,/already exists/);
  assert.match(rig.mirrorBranch(model,"bone-root").reason,/side branch/);
  assert.equal(JSON.stringify(model),before);
  model.parts.find(part=>part.id==="thigh-l").locked=true;
  assert.match(rig.mirrorBranch(model,"bone-thigh-l").reason,/Unlock/);
});

test("unnamed symmetry branches acquire side names and remain non-destructive",()=>{
  const model=character();
  model.parts=model.parts.filter(part=>!part.id.endsWith("-r"));
  model.parts.find(part=>part.id==="hip-l").name="Hip";
  model.armature=schema.normalizeVoxelArmature(model.armature,model.parts,model.width,model.height,model.depth,model.activePartId);
  const plan=rig.mirrorBranch(model,"bone-hip-l");
  assert.equal(plan.renames[0].name,"Hip.L");
  assert.equal(plan.additions[0].part.name,"Hip.R");
  assert.equal(model.parts.find(part=>part.id==="hip-l").name,"Hip");
});

// Pose reflection
test("flipping the pose reflects centre motion and swaps paired IK targets, poles and knee movement",()=>{
  const model=character(),{run,posed,entries}=harness(model);
  const left=model.armature.ikChains[0],right=model.armature.ikChains[1];
  left.target=v(5,21,5);left.pole=v(4,16,13);
  run('voxelModePoseGrab("bone-root",{x:0,y:0,z:0},voxelModePoseGrabBase("bone-root"),{x:1,y:2,z:0})');
  const before=history.capture(model),root=lookup(model.armature.bones,"bone-root");
  const originalHead=posed(root.id,root.headJointId);
  const lTarget={...left.target},rTarget={...right.target},lPole={...left.pole};
  const lKnee=posed(left.upperBoneId,lookup(model.armature.bones,left.upperBoneId).tailJointId);
  run("flipVoxelModePose()");
  near(posed(root.id,root.headJointId),v(model.width-originalHead.x,originalHead.y,originalHead.z));
  near(model.armature.ikChains[1].target,v(model.width-lTarget.x,lTarget.y,lTarget.z));
  near(model.armature.ikChains[0].target,v(model.width-rTarget.x,rTarget.y,rTarget.z));
  near(model.armature.ikChains[1].pole,v(model.width-lPole.x,lPole.y,lPole.z));
  near(posed(right.upperBoneId,lookup(model.armature.bones,right.upperBoneId).tailJointId),v(model.width-lKnee.x,lKnee.y,lKnee.z),0.001);
  assert.equal(entries.length,1);
  history.restore(model,before);run("invalidateVoxelModePosePreview()");
  assert.deepEqual(history.capture(model),before);
});

test("unconstrained pose reflections use both rest bases and leave locked pairs unchanged",()=>{
  const model=character();model.armature.ikChains=[];
  const {run}=harness(model);
  const l=lookup(model.parts,"thigh-l"),r=lookup(model.parts,"thigh-r");
  l.rotation=v(18,23,-40);r.rotation=v(0,0,0);
  const left=lookup(model.armature.bones,"bone-thigh-l"),right=lookup(model.armature.bones,"bone-thigh-r");
  const before=run("voxelModeBoneMatrices(true).skin.get('bone-thigh-l')");
  run("flipVoxelModePose()");
  const after=run("voxelModeBoneMatrices(true).skin.get('bone-thigh-r')");
  const point=(m,p)=>v(m[0]*p.x+m[4]*p.y+m[8]*p.z+m[12],m[1]*p.x+m[5]*p.y+m[9]*p.z+m[13],m[2]*p.x+m[6]*p.y+m[10]*p.z+m[14]);
  const p=v(5,16,6),expected=point(before,p);
  near(point(after,v(model.width-p.x,p.y,p.z)),v(model.width-expected.x,expected.y,expected.z));
  assert.ok(exporter(model).buildVoxelModeBlenderScript().payload.poseSkin.length>0);
  r.locked=true;
  const saved=structuredClone(r.rotation);
  run("flipVoxelModePose()");
  assert.deepEqual(r.rotation,saved);
  assert.ok(left&&right);
});

// Ring controls
test("rotation rings calculate signed angles in ordinary and edge-on projections",()=>{
  const handle={center:{x:0,y:0},u:{x:40,y:0},v:{x:0,y:40},tangent:{x:0,y:40}};
  assert.ok(Math.abs(rig.ringAngle(handle,{x:40,y:0},{x:0,y:40})-90)<1e-6);
  assert.ok(Math.abs(rig.ringAngle(handle,{x:40,y:0},{x:0,y:-40})+90)<1e-6);
  assert.ok(Math.abs(rig.ringAngle({...handle,v:{x:0,y:0},tangent:{x:40,y:0}},{x:0,y:0},{x:40,y:0})-180/Math.PI)<1e-6);
});

test("drawn viewport arrows and rotation rings can be picked by their visible axis positions",()=>{
  const model=character(), bone=lookup(model.armature.bones,"bone-root");
  const context2d=new Proxy({}, {get:(object,key)=>object[key]||(object[key]=()=>{})});
  let selected={mode:"move",boneId:bone.id,world:v(0,0,0)}, checked=true;
  const ctx=vm.createContext({
    voxelModePreviewCtx:context2d,voxelModel:()=>model,voxelModePoseModeActive:()=>true,
    voxelModeBoneDraw:{active:false},voxelModeBoneEdit:{active:false},voxelModeBindPaint:{active:false},voxelModeWeightPaint:{active:false},
    voxelModePoseGizmoSelection:()=>selected,voxelModeIsoPoint:(x,y,z)=>({x:x*20+100,y:y*20+100}),
    voxelModeScreenPoints:points=>points,document:{getElementById:id=>id==="voxel-pose-gizmo"?{checked}:null}
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../src/modules/renderer/editor/voxel-preview.js"),"utf8"),ctx);
  ctx.model=model;ctx.bone=bone;
  const draw=()=>vm.runInContext("drawVoxelModePoseGizmo({},model,0,bone)",ctx);
  const hit=(x,y)=>vm.runInContext(`voxelModePreviewHitPoint({x:${x},y:${y}})`,ctx);
  draw();
  assert.equal(hit(145,100).handle.axis,"x");
  assert.equal(hit(100,145).handle.axis,"y");
  assert.equal(hit(100,100).type,"background");
  selected={mode:"rotate",boneId:bone.id,world:v(0,0,0),matrix:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]};
  draw();
  assert.equal(hit(100+46/Math.sqrt(2),100+46/Math.sqrt(2)).handle.axis,"z");
  assert.equal(hit(100,100).type,"background");
  checked=false;draw();
  assert.equal(hit(145,100).type,"background");
});
