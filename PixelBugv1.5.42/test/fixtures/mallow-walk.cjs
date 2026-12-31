"use strict";

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const Package = require("../../src/modules/project-package.js");
const ik = require("../../src/modules/voxel-inverse-kinematics.js");
const { exporter, project, schema } = require("./voxel-ik-character.cjs");

// Walk poses
function walk(source) {
  const model = schema.normalizeVoxelModel(Package.parse(fs.readFileSync(source,"utf8")).voxelModel);
  model.sourceId = "pixelbug-mallow-walk";
  model.armature.name = "Mallow Walk Cycle";
  const lookup=(items,id)=>items.find(item=>item.id===id)||null;
  const ctx=vm.createContext({voxelAngle:d=>d*Math.PI/180,voxelModel:()=>model,
    voxelModeArmatureBones:()=>model.armature.bones,voxelModeBoneById:id=>lookup(model.armature.bones,id),
    voxelModePartById:id=>lookup(model.parts,id),voxelModeBoneJoint:id=>lookup(model.armature.joints,id),
    PixelBugVoxelInverseKinematics:ik,voxelModePreviewDirty:false});
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../../src/modules/renderer/editor/voxel-posing.js"),"utf8"),ctx);
  const snapshot=()=>Object.fromEntries(model.parts.map(part=>[part.id,{translation:{...part.translation},rotation:{...part.rotation},scale:{...part.scale}}]));
  const initial=snapshot(), originalChains=structuredClone(model.armature.ikChains);
  const stride=[3.5,1.75,0,-1.75,-3.5,-1.75,0,1.75];
  const lift=[0,0,0,0,0,1.65,2.6,1.5];
  const bob=[.85,1.1,.45,.15,.85,1.1,.45,.15];
  const frames=[];
  for(let i=0;i<8;i++){
    for(const part of model.parts) Object.assign(part,structuredClone(initial[part.id]));
    model.armature.ikChains=structuredClone(originalChains);
    model.parts.find(part=>part.id==="root").translation.y=bob[i];
    for(const [slot,side] of ["l","r"].entries()){
      const phase=(i+slot*4)%8, chain=model.armature.ikChains.find(item=>item.endBoneId==="bone-shin-"+side);
      chain.target.z+=stride[phase]; chain.target.y-=lift[phase];
      chain.pole.z+=stride[phase]*.45;
      lookup(model.parts,"upper-arm-"+side).rotation.x=-stride[phase]*5;
      lookup(model.parts,"forearm-"+side).rotation.x=-stride[phase]*1.5;
      lookup(model.parts,"ear-"+side).rotation.x=3*Math.sin(i*Math.PI/2+slot*Math.PI);
    }
    lookup(model.parts,"head").rotation.x=2*Math.sin(i*Math.PI/2);
    vm.runInContext("invalidateVoxelModePosePreview(); solveVoxelModeSavedIk()",ctx);
    frames.push({index:i,duration:125,cubes:structuredClone(model.cubes),poses:snapshot()});
    if(i===0) ctx.firstChains=structuredClone(model.armature.ikChains);
  }
  for(const part of model.parts) Object.assign(part,structuredClone(frames[0].poses[part.id]));
  model.armature.ikChains=ctx.firstChains;
  model.animationFrames=frames;
  model.animationActiveFrame=0;
  model.animationAutoCapture=false;
  model.animationInterpolation="linear";
  model.animationLoopMode="loop";
  return model;
}

if(require.main===module){
  const folder=process.argv[2]||path.resolve(__dirname,"../../examples");
  const model=walk(path.join(folder,"Mallow-Rabbit.pxbuild"));
  fs.writeFileSync(path.join(folder,"Mallow-Walk-Cycle.pxbuild"),project(model));
  fs.writeFileSync(path.join(folder,"Mallow-Walk-Cycle.py"),exporter(model,true).buildVoxelModeBlenderScript("surface",true).script);
}
module.exports={walk};
