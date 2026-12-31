"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const features = require("../src/modules/voxel-features.js");
const Package = require("../src/modules/project-package.js");
const { character, project, schema } = require("./fixtures/voxel-ik-character.cjs");

const near = (a,b) => assert.ok(Math.abs(a-b)<1e-9, `${a} differs from ${b}`);
const pose = x => ({ root:{translation:{x,y:0,z:0},rotation:{x:0,y:0,z:0},scale:{x:1,y:1,z:1}} });

// Easing math
test("timing curves preserve endpoints, remain monotonic and do not overshoot", () => {
  for(const start of [0,20,50,100]) for(const end of [0,35,70,100]) {
    const curve={start,end};
    assert.equal(features.poseCurveProgress(0,curve),0);
    assert.equal(features.poseCurveProgress(1,curve),1);
    let previous=0;
    for(let i=1;i<=100;i++) {
      const current=features.poseCurveProgress(i/100,curve);
      assert.ok(current>=previous && current<=1);
      previous=current;
    }
  }
  assert.equal(features.poseCurveProgress(.4,{}),.4);
  assert.ok(features.poseCurveProgress(.25,{start:100,end:0})<.25);
  assert.ok(features.poseCurveProgress(.75,{start:0,end:100})>.75);
  assert.deepEqual(features.normalizePoseCurve({start:500,end:"75"}),{start:100,end:0});
});

test("ping-pong and reverse use the same timing curve in reverse", () => {
  const frames=[{curve:{start:90,end:20}},{curve:{start:30,end:70}},{curve:{start:0,end:50}}];
  for(const t of [0,.1,.25,.5,.9,1]) {
    const forward=features.poseTransitionProgress(frames,0,1,1-t,"pingpong");
    near(features.poseTransitionProgress(frames,1,0,t,"pingpong"),1-forward);
    near(features.poseTransitionProgress(frames,2,0,t,"loop"),features.poseCurveProgress(t,frames[2].curve));
  }
  assert.deepEqual(features.reversePoseCurves(frames),[{start:70,end:30},{start:20,end:90},{start:50,end:0}]);
  assert.equal(features.poseTransitionProgress(frames,2,2,.5,"once"),0);
});

// Project persistence
test("curve data survives project roundtrip and invalid values are bounded", () => {
  const model=character();
  model.animationFrames=[{duration:120,cubes:model.cubes,poses:pose(0),curve:{start:70,end:30}},{duration:240,cubes:model.cubes,poses:pose(4),curve:{start:-50,end:800}}];
  model.animationInterpolation="curve";
  const loaded=schema.normalizeVoxelModel(Package.parse(project(model)).voxelModel);
  assert.equal(loaded.animationInterpolation,"curve");
  assert.deepEqual(loaded.animationFrames[0].curve,{start:70,end:30});
  assert.deepEqual(loaded.animationFrames[1].curve,{start:0,end:100});
  const old=schema.normalizeVoxelModel({...model,animationInterpolation:"linear",animationFrames:[{duration:120,cubes:[],poses:pose(0)}]});
  assert.equal(old.animationInterpolation,"linear");
  assert.equal(old.animationFrames[0].curve,undefined);
  assert.equal(schema.normalizeVoxelModel({...model,animationInterpolation:"invalid"}).animationInterpolation,"step");
});

// Frame baking
test("baking keeps original poses, duration, source geometry and independent frame data", () => {
  const first={duration:123,cubes:[{x:1,weights:[{boneId:"a",weight:1}]}],poses:pose(0),curve:{start:100,end:0}};
  const second={duration:83,cubes:[{x:2}],poses:pose(10),curve:{start:0,end:100}};
  const frames=[first,second];
  const plan=features.poseCurveBakePlan(frames,"loop");
  assert.equal(plan.samples.length,5);
  const baked=features.bakePoseCurves(frames,plan);
  assert.equal(baked.reduce((sum,frame)=>sum+frame.duration,0),206);
  assert.deepEqual(baked[0].poses,first.poses);
  assert.deepEqual(baked[3].poses,second.poses);
  near(baked[1].poses.root.translation.x,features.poseCurveProgress(1/3,first.curve)*10);
  assert.ok(baked.every(frame=>frame.duration>=40&&!frame.curve));
  baked[1].cubes[0].weights[0].weight=.2;
  assert.equal(first.cubes[0].weights[0].weight,1);
  assert.equal(baked[0].cubes[0].weights[0].weight,1);
  assert.equal(features.poseCurveBakePlan(frames,"once").samples.length,4);
  assert.match(features.poseCurveBakePlan(frames,"pingpong").reason,/Loop/);
  assert.match(features.poseCurveBakePlan(frames,"loop",4).reason,/too many/);
  assert.match(features.poseCurveBakePlan([{...first,cubes:Array(40000) },second],"loop").reason,/too many/);
});

// Control wiring
test("curve sliders and presets update only the selected outgoing transition with history", () => {
  const fields=new Map();
  const ctx2d=new Proxy({}, {get:()=>()=>{},set:()=>true});
  for(const name of ["panel","graph","transition","preset","start","end","start-value","end-value","all","bake"]) fields.set("voxel-curve-"+name,{value:"0",hidden:false,disabled:false,textContent:"",width:260,height:138,getContext:()=>ctx2d,setAttribute(){}});
  const field=name=>fields.get("voxel-curve-"+name);
  const model={animationInterpolation:"curve",animationLoopMode:"loop",animationFrames:[{duration:120,cubes:[],poses:pose(0)},{duration:120,cubes:[],poses:pose(10)}]};
  const history=[];
  const context=vm.createContext({voxelModel:()=>model,voxelModeAnimationEditingFrame:0,voxelModeAnimationPlaying:false,VoxelFeatures:features,
    document:{getElementById:id=>fields.get(id)},canvasBackgroundColor:()=>"#fff",canvasMutedColor:()=>"#999",canvasInkColor:()=>"#000",
    cloneVoxelModeModel:()=>structuredClone(model),pushVoxelModeSnapshotHistory:before=>history.push(before),saveLocal(){},setStatus(){}});
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../src/modules/renderer/editor/voxel-animation.js"),"utf8"),context);
  vm.runInContext("bindVoxelModeCurveControls()",context);
  field("preset").value="both";
  field("preset").onchange();
  assert.equal(model.animationFrames[0].curve.start,100);
  assert.equal(model.animationFrames[0].curve.end,100);
  assert.equal(model.animationFrames[1].curve,undefined);
  assert.equal(history.length,1);
  field("start").value="60";
  field("start").oninput();
  assert.equal(model.animationFrames[0].curve.start,100);
  field("start").onchange();
  assert.equal(model.animationFrames[0].curve.start,60);
  assert.equal(history.length,2);
  field("all").onclick();
  assert.equal(model.animationFrames[1].curve.start,60);
  assert.equal(history.length,3);
  context.voxelModeAnimationPlaying=true;
  field("end").value="0";
  field("end").onchange();
  assert.equal(model.animationFrames[0].curve.end,100);
});

// Playback sampling
test("the playback renderer samples curved motion without changing stored poses", () => {
  const source=fs.readFileSync(path.join(__dirname,"../src/modules/renderer/editor/voxel-animation.js"),"utf8");
  const code=source.slice(source.indexOf("  function voxelModeAnimationPreviewNextIndex("),source.indexOf("  function updateVoxelModeAnimationLoop("));
  const frames=[{duration:400,poses:pose(0),curve:{start:100,end:0}},{duration:400,poses:pose(10),curve:{start:0,end:100}}];
  const model={animationInterpolation:"curve",animationLoopMode:"loop",animationSpeed:1};
  const original=structuredClone(frames);
  let displayed;
  const context=vm.createContext({voxelModel:()=>model,voxelModeAnimationFrames:()=>frames,VoxelFeatures:features,voxelModeScreen:true,
    voxelModeAnimationPlaying:true,voxelModeAnimationFrame:0,voxelModeAnimationLastTime:0,voxelModeAnimationElapsed:100,voxelModeAnimationDirection:1,
    voxelModeAnimationRequest:0,withVoxelModePreviewFrame:(_frame,_render,poses)=>{displayed=poses;},
    updateVoxelModeAnimationPlaybackIndicator(){},requestAnimationFrame:()=>1});
  vm.runInContext(code,context);
  vm.runInContext("runVoxelModeAnimationPreview(100)",context);
  near(displayed.root.translation.x,10*features.poseCurveProgress(.25,frames[0].curve));
  model.animationInterpolation="linear";
  vm.runInContext("runVoxelModeAnimationPreview(100)",context);
  near(displayed.root.translation.x,2.5);
  model.animationInterpolation="step";
  vm.runInContext("runVoxelModeAnimationPreview(100)",context);
  near(displayed.root.translation.x,0);
  assert.deepEqual(frames,original);
});
