"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Features = require("../src/modules/voxel-features.js");
const Package = require("../src/modules/project-package.js");
const {character,exporter,schema} = require("./fixtures/voxel-ik-character.cjs");
const pose = x => ({root:{translation:{x,y:0,z:0}}});
const frames = () => [0,10,20].map((x,index)=>({index,duration:120,poses:pose(x),cubes:[],curve:{start:100,end:20}}));

// Timing boundaries
test("retiming preserves neighboring duration and bounds",()=>{
  assert.deepEqual(Features.retimeDurationPair(120,120,30),{before:150,current:90,shift:30});
  assert.deepEqual(Features.retimeDurationPair(120,120,1000),{before:200,current:40,shift:80});
  assert.deepEqual(Features.retimeDurationPair(120,120,-1000),{before:40,current:200,shift:-80});
  assert.deepEqual(Features.retimeDurationPair(1990,100,90),{before:2000,current:90,shift:10});
  assert.equal(Features.retimeDurationPair(30,120,10),null);
});

// Breakdown poses
test("breakdowns sample the correct transition without modifying the source",()=>{
  const keys=frames(), original=structuredClone(keys);
  const plan=Features.poseBreakdownPlan(keys,0,50,"loop","linear");
  assert.equal(plan.first,60);assert.equal(plan.second,60);
  assert.equal(plan.poses.root.translation.x,5);
  const curved=Features.poseBreakdownPlan(keys,0,50,"loop","curve");
  assert.equal(curved.poses.root.translation.x,10*Features.poseCurveProgress(.5,keys[0].curve));
  assert.deepEqual(curved.leftCurve,{start:100,end:0});
  assert.deepEqual(curved.rightCurve,{start:0,end:20});
  assert.equal(Features.poseBreakdownPlan(keys,2,50,"loop","linear").poses.root.translation.x,10);
  assert.ok(Features.poseBreakdownPlan(keys,2,50,"once","linear").reason);
  assert.ok(Features.poseBreakdownPlan(keys,0,50,"pingpong","linear").reason);
  assert.ok(Features.poseBreakdownPlan(keys,0,10,"loop","linear").reason);
  assert.ok(Features.poseBreakdownPlan(keys,0,50,"loop","linear",3).reason);
  assert.deepEqual(keys,original);
});

// Trail bounds
test("motion trails mark keys, close loops, respect step modes and bound samples",()=>{
  const keys=frames();
  const smooth=Features.poseTrailSamples(keys,"loop","linear");
  assert.equal(smooth.length,13);
  assert.equal(smooth[1].poses.root.translation.x,2.5);
  assert.deepEqual(smooth[0],smooth.at(-1));
  assert.equal(Features.poseTrailSamples(keys,"once","step").length,3);
  assert.equal(Features.poseTrailSamples(keys,"pingpong","linear").length,9);
  assert.equal(Features.poseTrailSamples(Array.from({length:240},()=>keys[0]),"loop","curve").length,241);
  keys[1].poses=null;
  assert.ok(Features.poseTrailSamples(keys,"once","linear").includes(null));
});

// Mallow export
test("edited Mallow animation exports a nine-key one-second clip with original rig and geometry",()=>{
  const model=schema.normalizeVoxelModel(Package.parse(fs.readFileSync(path.join(__dirname,"../examples/Mallow-Walk-Cycle.pxbuild"),"utf8")).voxelModel);
  const keys=model.animationFrames, original=structuredClone(keys[0].cubes);
  const split=Features.poseBreakdownPlan(keys,0,50,model.animationLoopMode,model.animationInterpolation);
  assert.equal(split.reason,undefined);
  keys[0].duration=split.first;
  keys.splice(1,0,{index:1,duration:split.second,poses:split.poses,cubes:structuredClone(original)});
  keys.forEach((frame,index)=>frame.index=index);
  const timing=Features.retimeDurationPair(keys[0].duration,keys[1].duration,10);
  keys[0].duration=timing.before;keys[1].duration=timing.current;
  const result=exporter(model,true).buildVoxelModeBlenderScript("surface",true);
  assert.equal(result.payload.animation.sourceFrameCount,9);
  assert.equal(result.payload.animation.duration,1000);
  assert.equal(model.armature.ikChains.length,2);
  assert.equal(model.armature.bones.length,23);
  assert.deepEqual(keys[1].cubes,original);
  if(process.env.PIXELBUG_TIMING_TEST_SCRIPT) fs.writeFileSync(process.env.PIXELBUG_TIMING_TEST_SCRIPT,result.script);
});

// Editor integration
test("breakdown and retiming commit complete snapshots once, without sharing geometry or reordering keys",()=>{
  const vm=require("node:vm"), model=character();
  model.animationFrames=frames(); model.animationActiveFrame=0;
  model.animationFrames[0].cubes=[{x:1,weights:[{boneId:"bone-root",weight:1}]}];
  model.animationLoopMode="loop";model.animationInterpolation="linear";
  const history=[];
  const context=vm.createContext({voxelModel:()=>model,voxelModeAnimationFrames:()=>model.animationFrames,
    voxelModeAnimationActiveIndex:()=>model.animationActiveFrame,document:{getElementById:()=>({value:50})},
    VoxelFeatures:Features,MAX_PROJECT_FRAMES:240,voxelModeAnimationPlaying:false,voxelModePoseFastPreview:false,
    clone:structuredClone,cloneVoxelModeModel:()=>structuredClone(model),syncVoxelModeAnimationFrameFromModel(){},
    loadVoxelModeAnimationFrame:index=>{model.animationActiveFrame=index;},
    pushVoxelModeSnapshotHistory:before=>history.push({before,after:structuredClone(model)}),
    setStatus(){},updateVoxelModeAnimationControls(){},saveLocal(){},voxelModeAnimationTimelineSignature:""});
  const source=fs.readFileSync(path.join(__dirname,"../src/modules/renderer/editor/voxel-animation.js"),"utf8");
  vm.runInContext(source.slice(source.indexOf("  // Pose breakdown"),source.indexOf("  // Pose insertion")),context);
  vm.runInContext("insertVoxelModeBreakdown()",context);
  assert.deepEqual(model.animationFrames.map(f=>f.duration),[60,60,120,120]);
  assert.equal(model.animationFrames[1].poses.root.translation.x,5);
  assert.equal(history[0].after.animationActiveFrame,1);
  assert.equal(history[0].before.animationActiveFrame,0);
  assert.notEqual(model.animationFrames[1].cubes[0].weights,model.animationFrames[0].cubes[0].weights);
  const poses=model.animationFrames.map(f=>f.poses);
  assert.equal(vm.runInContext("retimeVoxelModeKey(1,10,60,60)",context),true);
  assert.deepEqual(model.animationFrames.map(f=>f.duration),[70,50,120,120]);
  assert.deepEqual(model.animationFrames.map(f=>f.poses),poses);
  assert.equal(vm.runInContext("retimeVoxelModeKey(1,10,60,60)",context),false);
  context.voxelModeAnimationPlaying=true;
  assert.equal(vm.runInContext("retimeVoxelModeKey(1,10,70,50)",context),false);
  assert.equal(history.length,2);
});

// Trail rendering
function trailHarness(model,boneId) {
  const vm=require("node:vm"), bones=model.armature.bones,joints=model.armature.joints,parts=model.parts;
  const byId=(items,id)=>items.find(item=>item.id===id)||null;
  const dots=[],lines=[],status={textContent:""},fields={"voxel-motion-trail-toggle":{checked:true},"voxel-motion-trail-bone":{value:boneId},"voxel-motion-trail-status":status};
  const ctx={save(){},restore(){},beginPath(){},moveTo(){},lineTo(x,y){lines.push([x,y]);},stroke(){},fill(){},setLineDash(){},arc(x,y,r){dots.push([x,y,r]);}};
  const context=vm.createContext({voxelAngle:d=>d*Math.PI/180,voxelModel:()=>model,voxelModeArmatureBones:()=>bones,
    voxelModeBoneById:id=>byId(bones,id),voxelModeBoneJoint:id=>byId(joints,id),voxelModePartById:id=>byId(parts,id),
    voxelModeAnimationFrames:()=>model.animationFrames,voxelModeAnimationActiveIndex:()=>1,
    document:{getElementById:id=>fields[id]},VoxelFeatures:Features,voxelToolWorkspaceOverlay:{hidden:false,dataset:{activeWorkspace:"animation"}},
    voxelModeAnimationPlaying:false,voxelModePoseFastPreview:false,voxelModePreviewCtx:ctx,canvasInkColor:()=>"#000",
    voxelModeIsoPoint:(x,y,z)=>({x,y,z}),voxelModeScreenPoints:points=>points,model});
  const editor=file=>fs.readFileSync(path.join(__dirname,"../src/modules/renderer/editor",file),"utf8");
  vm.runInContext(editor("voxel-posing.js"),context);
  vm.runInContext("let calls=0; const rawMatrices=voxelModeBoneMatrices; {const voxelModeBoneMatrices=(...args)=>{calls++;return rawMatrices(...args);};"+editor("voxel-motion-trails.js")+";globalThis.drawTrail=drawVoxelModeMotionTrail;}",context);
  return {context,dots,lines,status,fields,draw:()=>vm.runInContext("drawTrail({},model,0)",context),calls:()=>vm.runInContext("calls",context),
    setPose:snapshot=>{for(const part of parts) if(snapshot[part.id]) Object.assign(part,structuredClone(snapshot[part.id]));vm.runInContext("invalidateVoxelModeBoneMatrices(false)",context);}};
}

test("bone-tip overlay keeps cached path visible in playback, updates its current ring and pauses during posing",()=>{
  const model=character();
  model.animationFrames=frames();model.animationInterpolation="linear";model.animationLoopMode="loop";
  const h=trailHarness(model,"bone-root");
  h.draw();
  assert.equal(h.dots.length,4);
  assert.equal(h.dots[1][0]-h.dots[0][0],10);
  assert.equal(h.dots[1][2],4.5);
  assert.equal(h.dots[3][2],10);
  assert.match(h.status.textContent,/Root · 3 keys · Pink path/);
  const calls=h.calls(), initial=h.dots.at(-1);
  h.context.voxelModeAnimationPlaying=true;
  h.setPose({root:{translation:{x:12,y:0,z:0}}});
  h.draw();
  assert.equal(h.calls(),calls);
  assert.equal(h.dots.length,8);
  assert.equal(h.dots.at(-1)[0]-initial[0],12);
  h.context.voxelModePoseFastPreview=true;
  h.draw();
  assert.equal(h.dots.length,8);
  assert.match(h.status.textContent,/Paused while posing/);
  h.context.voxelModePoseFastPreview=false;
  h.context.voxelToolWorkspaceOverlay.dataset.activeWorkspace="rigging";
  h.draw(); assert.equal(h.dots.length,8);
});

test("trail reports stationary tips, projection overlap and missing pose keys instead of silently disappearing",()=>{
  const model=character();
  model.animationFrames=frames();
  model.animationInterpolation="linear";model.animationLoopMode="loop";
  const h=trailHarness(model,"bone-root");
  h.context.voxelModeScreenPoints=points=>points.map(point=>({x:0,y:point.y}));
  h.draw();
  assert.match(h.status.textContent,/Path overlaps in this view/);
  assert.equal(h.dots.at(-1)[2],10);
  model.animationFrames.forEach(frame=>{frame.poses=pose(0);});
  h.draw();
  assert.match(h.status.textContent,/Tip stationary/);
  model.animationFrames.splice(1);
  h.draw();
  assert.match(h.status.textContent,/Record at least two pose keys/);
});

test("Mallow foot and hand trails render distinct recorded positions with the selected bone and track playback",()=>{
  const model=schema.normalizeVoxelModel(Package.parse(fs.readFileSync(path.join(__dirname,"../examples/Mallow-Walk-Cycle.pxbuild"),"utf8")).voxelModel);
  const h=trailHarness(model,"bone-foot-l");
  h.context.voxelModeIsoPoint=(x,y,z)=>({x:8*(x+z),y:8*y});
  h.setPose(model.animationFrames[0].poses);
  h.draw();
  assert.match(h.status.textContent,/Foot.L · 8 keys · Pink path/);
  assert.ok(h.dots.length>=5);
  const left=h.dots.at(-1), count=h.calls();
  h.setPose(model.animationFrames[4].poses);
  h.context.voxelModeAnimationPlaying=true;
  h.draw();
  assert.equal(h.calls(),count);
  assert.ok(Math.hypot(h.dots.at(-1)[0]-left[0],h.dots.at(-1)[1]-left[1])>8);
  h.fields["voxel-motion-trail-bone"].value="bone-hand-r";
  h.draw();
  assert.match(h.status.textContent,/Hand.R · 8 keys · Pink path/);
  assert.ok(h.calls()>count);
});

test("preview routes allow cached trails during animation and omit exported spins and frames",()=>{
  const preview=fs.readFileSync(path.join(__dirname,"../src/modules/renderer/editor/voxel-preview.js"),"utf8");
  const animation=fs.readFileSync(path.join(__dirname,"../src/modules/renderer/editor/voxel-animation.js"),"utf8");
  const route=preview.slice(preview.indexOf("const trail = transform"),preview.indexOf("const cubeCount",preview.indexOf("const trail = transform")));
  const vm=require("node:vm");
  let calls=0;
  const context=vm.createContext({model:{},angle:0,drawVoxelModeMotionTrail(){calls++;}});
  vm.runInContext("function route(options){"+route+"trail({});}",context);
  vm.runInContext("route({animationPreview:true})",context); assert.equal(calls,1);
  vm.runInContext("route({exporting:true});route({hideGuides:true});route({hideMotionTrail:true});",context);assert.equal(calls,1);
  assert.match(animation,/voxelModeTurntableAngle = i \* Math.PI \* 2 \/ 20;\s*drawVoxelModePreview\(\{ hideMotionTrail: true \}\)/);
});
