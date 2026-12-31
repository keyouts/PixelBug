"use strict";

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ik = require("../../src/modules/voxel-inverse-kinematics.js");
const { character, project } = require("./voxel-ik-character.cjs");

// Squat animation
const model=character();
model.sourceId="pixelbug-curve-test";
model.armature.name="Curve Test Character";
const lookup=(items,id)=>items.find(item=>item.id===id)||null;
const renderer=vm.createContext({voxelAngle:d=>d*Math.PI/180,voxelModel:()=>model,
  voxelModeArmatureBones:()=>model.armature.bones,voxelModeBoneById:id=>lookup(model.armature.bones,id),
  voxelModePartById:id=>lookup(model.parts,id),voxelModeBoneJoint:id=>lookup(model.armature.joints,id),
  PixelBugVoxelInverseKinematics:ik,voxelModePreviewDirty:false});
vm.runInContext(fs.readFileSync(path.join(__dirname,"../../src/modules/renderer/editor/voxel-posing.js"),"utf8"),renderer);
const snapshot=()=>Object.fromEntries(model.parts.map(part=>[part.id,{translation:{...part.translation},rotation:{...part.rotation},scale:{...part.scale}}]));
const initial=snapshot();
vm.runInContext('voxelModePoseGrab("bone-root",{x:0,y:0,z:0},voxelModePoseGrabBase("bone-root"),{x:0,y:3,z:0})',renderer);
const crouched=snapshot();
for(const part of model.parts) Object.assign(part,structuredClone(initial[part.id]));
model.animationInterpolation="curve";
model.animationLoopMode="loop";
model.animationActiveFrame=0;
model.animationFrames=[initial,crouched].map((poses,index)=>({index,duration:800,cubes:structuredClone(model.cubes),poses,curve:{start:100,end:100}}));
const folder=process.argv[2]||path.resolve(__dirname,"../../examples");
fs.mkdirSync(folder,{recursive:true});
fs.writeFileSync(path.join(folder,"Curve-Test-Character.pxbuild"),project(model));
