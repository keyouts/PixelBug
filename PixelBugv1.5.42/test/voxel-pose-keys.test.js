"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { character, exporter, schema } = require("./fixtures/voxel-ik-character.cjs");
const Package = require("../src/modules/project-package.js");
const editor = file=>fs.readFileSync(path.join(__dirname,"../src/modules/renderer/editor",file),"utf8");
const snapshot = model=>Object.fromEntries(model.parts.map(part=>[part.id,{translation:{...part.translation},rotation:{...part.rotation},scale:{...part.scale}}]));

// Manual keying
test("pose insertion updates the selected snapshot only and ignores playback or unfinished drags",()=>{
  const model=character(), first=snapshot(model);
  model.animationFrames=[{duration:125,cubes:structuredClone(model.cubes),poses:first},{duration:125,cubes:structuredClone(model.cubes),poses:structuredClone(first)}];
  model.parts[0].translation.y=2;
  const history=[];
  const source=editor("voxel-animation.js");
  const context=vm.createContext({voxelModel:()=>model,voxelModeParts:()=>model.parts,voxelModeAnimationEditingFrame:0,voxelModeAnimationPlaying:false,voxelModePoseFastPreview:false,
    voxelModeBoneEdit:{active:false},voxelModeBoneDraw:{active:false},voxelModeBindPaint:{active:false},voxelModeWeightPaint:{active:false},
    cloneVoxelModeModel:()=>structuredClone(model),pushVoxelModeSnapshotHistory:before=>history.push(before),setStatus(){},saveLocal(){},updateVoxelModeAnimationControls(){}});
  vm.runInContext(source.slice(source.indexOf("  function voxelModeCurrentPoseSnapshot"),source.indexOf("  function voxelModePoseSnapshotCount"))+
    source.slice(source.indexOf("  function voxelModePoseSnapshotsMatch"),source.indexOf("  function voxelModeApplyPoseSnapshot"))+
    source.slice(source.indexOf("  function voxelModeAnimationFrames"),source.indexOf("  function voxelModeAnimationSignature"))+
    source.slice(source.indexOf("  function insertVoxelModePoseKey"),source.indexOf("  function captureVoxelModeAnimationFrame")),context);
  vm.runInContext("insertVoxelModePoseKey()",context);
  assert.equal(model.animationFrames[0].poses.root.translation.y,2);
  assert.equal(model.animationFrames[1].poses.root.translation.y,0);
  assert.deepEqual(model.animationFrames[0].cubes,history[0].animationFrames[0].cubes);
  vm.runInContext("insertVoxelModePoseKey()",context);
  assert.equal(history.length,1);
  model.parts[0].translation.y=4;
  context.voxelModeAnimationPlaying=true;
  vm.runInContext("insertVoxelModePoseKey()",context);
  assert.equal(model.animationFrames[0].poses.root.translation.y,2);
  context.voxelModeAnimationPlaying=false; context.voxelModePoseFastPreview=true;
  vm.runInContext("insertVoxelModePoseKey()",context);
  assert.equal(history.length,1);
});

test("I only inserts a key in the focused pose viewport and preserves joint insertion and remapped shortcuts",()=>{
  const source=editor("keyboard-events.js");
  const block=source.slice(source.indexOf('      if (voxelModeBoneEdit.active && e.key.toLowerCase() === "i")'),source.indexOf('      if (voxelModeBoneEdit.active && ["x"'));
  let keys=0,joints=0,prevents=0;
  const canvas={}, context=vm.createContext({voxelModeBoneEdit:{active:false},voxelModePreviewCanvas:canvas,document:{activeElement:canvas},voxelModePoseModeActive:()=>true,shortcuts:{toolEyedropper:"I"},shortcutMatches:(e,c)=>e.key.toUpperCase()===c,insertVoxelModePoseKey:()=>keys++,insertVoxelModeBoneJoint:()=>joints++});
  vm.runInContext("function route(e){"+block+"}",context);
  const press=(options={})=>{context.event={key:"i",preventDefault:()=>prevents++,...options};vm.runInContext("route(event)",context);};
  press(); assert.equal(keys,1);
  press({repeat:true}); assert.equal(keys,1);
  press({ctrlKey:true}); assert.equal(keys,1);
  context.document.activeElement={};press();assert.equal(keys,1);
  context.document.activeElement=canvas;context.voxelModePoseModeActive=()=>false;press();assert.equal(keys,1);
  context.voxelModeBoneEdit.active=true;press();assert.equal(joints,1);
  context.voxelModeBoneEdit.active=false;context.voxelModePoseModeActive=()=>true;context.shortcuts={toolLine:"I"};press();assert.equal(keys,1);
  assert.equal(prevents,3);
});

// Script export
test("animation scripts preserve pose snapshots, elapsed time, easing, loop and static rig export",()=>{
  const model=character(), initial=snapshot(model), second=structuredClone(initial), third=structuredClone(initial);
  second.root.translation.y=2; third.root.translation.y=4;
  model.animationFrames=[initial,second,third].map((poses,index)=>({poses,duration:125,cubes:structuredClone(model.cubes),curve:{start:100,end:0},index}));
  model.animationInterpolation="curve";model.animationLoopMode="loop";
  const before=structuredClone(model), rig=exporter(model);
  assert.equal(rig.buildVoxelModeBlenderScript().payload.animation,undefined);
  const result=rig.buildVoxelModeBlenderScript("surface",true), clip=result.payload.animation;
  assert.equal(clip.duration,375);assert.equal(clip.samples.length,13);
  assert.equal(clip.interpolation,"LINEAR");
  const root=sample=>sample.skin.find(item=>item.id==="bone-root").matrix[13];
  assert.ok(Math.abs(root(clip.samples[4])-2)<1e-6);
  assert.ok(root(clip.samples[1])<.5);
  assert.deepEqual(clip.samples.at(-1).skin,clip.samples[0].skin);
  assert.deepEqual(model,before);
  model.animationLoopMode="pingpong";
  assert.equal(rig.buildVoxelModeBlenderScript("surface",true).payload.animation.duration,500);
  model.animationLoopMode="once";model.animationInterpolation="step";
  const once=rig.buildVoxelModeBlenderScript("surface",true).payload.animation;
  assert.equal(once.interpolation,"CONSTANT");assert.equal(once.samples.length,4);
  assert.deepEqual(once.samples.at(-1).skin,once.samples.at(-2).skin);
  model.animationFrames[1].cubes[0].color="#ff0000";
  assert.throws(()=>rig.buildVoxelModeBlenderScript("surface",true),/same voxel geometry/);
});

test("Mallow walk fixture retains the original character and eight pose keys",()=>{
  const folder=path.join(__dirname,"../examples"), load=file=>schema.normalizeVoxelModel(Package.parse(fs.readFileSync(path.join(folder,file),"utf8")).voxelModel);
  const original=load("Mallow-Rabbit.pxbuild"), walk=load("Mallow-Walk-Cycle.pxbuild");
  assert.deepEqual(walk.cubes,original.cubes);
  assert.equal(walk.armature.bones.length,23);
  assert.equal(walk.armature.ikChains.length,2);
  assert.equal(walk.animationFrames.length,8);
  assert.equal(walk.animationFrames.reduce((sum,frame)=>sum+frame.duration,0),1000);
  assert.equal(walk.animationAutoCapture,false);
  assert.notDeepEqual(walk.animationFrames[0].poses,walk.animationFrames[4].poses);
});
