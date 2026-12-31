"use strict";

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const Schema = require("../../src/modules/renderer/voxel-model-schema.js");
const Rig = require("../../src/modules/renderer/voxel-rig-export.js");
const Weighting = require("../../src/modules/voxel-weighting.js");
const Package = require("../../src/modules/project-package.js");
const Guard = require("../../src/modules/project-guard.js");
const { bytesToBase64 } = require("../../src/modules/renderer/export-codecs.js");

const v = (x, y, z) => ({ x, y, z });
const isHexColor = color => /^#[0-9a-f]{6}$/i.test(color);
const schema = Schema.create({
  VOXEL_MODE_VIEW_LABELS:["Front","Right","Back","Left","Top","Bottom"],
  VOXEL_MODE_CAMERA_PRESETS:Array.from({length:7},(_,i)=>({yaw:i*Math.PI/4,pitch:0})),
  VOXEL_MODE_TOOLS:["paint","erase","orbit"], VOXEL_MODE_MATERIALS:["matte"],
  MAX_PROJECT_FRAMES:240, MAX_VOXEL_MODE_CANVAS_DIMENSION:512, MAX_VOXEL_MODE_DEPTH:64, MAX_VOXEL_MODE_CUBES:3200000,
  VoxelWeighting:Weighting, VoxelFeatures:null, isHexColor
});

// Character geometry
function character() {
  const parts = [{ id:"root", name:"Root", rigBone:true, rigHead:v(8,6,4), pivot:v(8,12,4) }];
  const cubes = [], chains = [];
  function box(partId, color, x0, x1, y0, y1, z0, z1) {
    for (let y=y0;y<y1;y++) for (let z=z0;z<z1;z++) for (let x=x0;x<x1;x++) {
      cubes.push({x,y,z,color,material:"matte",partId,boneId:"bone-"+partId,weights:[{boneId:"bone-"+partId,weight:1}]});
    }
  }
  box("root","#f0c78c",6,10,1,5,2,6);
  box("root","#659b9c",6,10,5,11,2,6);
  box("root","#575f79",5,11,11,13,3,5);
  box("root","#659b9c",4,6,6,10,3,5);
  box("root","#659b9c",10,12,6,10,3,5);
  for (const [side,x,color] of [["L",5,"#7794c8"],["R",11,"#c58c68"]]) {
    const id = side.toLowerCase(), hip = "hip-"+id, thigh = "thigh-"+id, shin = "shin-"+id, foot = "foot-"+id;
    parts.push({id:hip,name:"Hip."+side,parentId:"root",rigBone:true,pivot:v(x,12,4)},
      {id:thigh,name:"Thigh."+side,parentId:hip,rigBone:true,pivot:v(x,17,5)},
      {id:shin,name:"Shin."+side,parentId:thigh,rigBone:true,pivot:v(x,23,4)},
      {id:foot,name:"Foot."+side,parentId:shin,rigBone:true,pivot:v(x,23,7)});
    box(thigh,color,x-1,x+1,13,17,3,5);
    box(shin,color,x-1,x+1,17,23,3,5);
    box(foot,"#393b4a",x-1,x+1,23,24,3,7);
    chains.push({upperBoneId:"bone-"+thigh,endBoneId:"bone-"+shin,footBoneId:"bone-"+foot,target:v(x,23,4),pole:v(x,17,12)});
  }
  return schema.normalizeVoxelModel({sourceId:"pixelbug-ik-test-character",width:16,height:24,depth:8,origin:v(8,12,4),
    parts,cubes,armature:{name:"IK Test Character",ikChains:chains},activePartId:"root",deformationMode:"smooth",rigVisible:true,rigPreview:true});
}

// Export fixture
function exporter(model, shared = false) {
  const bones=model.armature.bones, joints=model.armature.joints, parts=model.parts;
  const byId=(items,id)=>items.find(item=>item.id===id)||null;
  const ctx=vm.createContext({voxelAngle:d=>d*Math.PI/180,voxelModel:()=>model,voxelModeArmatureBones:()=>bones,
    voxelModeBoneById:id=>byId(bones,id),voxelModeBoneJoint:id=>byId(joints,id),voxelModePartById:id=>byId(parts,id)});
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../../src/modules/renderer/editor/voxel-posing.js"),"utf8"),ctx);
  const matrices=(includePose=true,snapshot=null)=>{ctx.snapshot=snapshot;return vm.runInContext(`voxelModeBoneMatrices(${includePose},snapshot)`,ctx);};
  const map=new Map(model.cubes.map(c=>[`${c.x},${c.y},${c.z}`,c]));
  return Rig.create({VoxelFeatures:require("../../src/modules/voxel-features.js"),voxelModel:()=>model,voxelModeCleanPartName:schema.voxelModeCleanPartName,
    voxelModeParts:()=>parts,voxelModeArmatureBones:()=>bones,voxelModeArmature:()=>model.armature,
    voxelModeBoneByPartId:id=>bones.find(bone=>bone.partId===id),voxelModeBoneById:id=>byId(bones,id),
    voxelModeMap:()=>map,voxelModeSortedCubes:()=>model.cubes,voxelModeCubeInfluences:(c,point)=>shared ? Weighting.sharedPointWeights(point,(x,y,z)=>map.get(`${x},${y},${z}`),[],new Set(bones.filter(bone=>bone.deform!==false).map(bone=>bone.id))) : c.weights,
    VOXEL_MODE_MATERIALS:["matte"],isHexColor,voxelModeMaterialName:(color,material)=>material+"-"+color.slice(1),bytesToBase64,voxelModeBoneMatrices:matrices});
}

function project(model) {
  const pixels = Array.from({length:16},()=>Array(16).fill(null));
  const value = {name:model.armature.name || "IK Test Character",width:16,height:16,size:16,activeFrame:0,activeLayer:0,
    palette:["#f0c78c","#659b9c","#7794c8","#c58c68","#393b4a"],frames:[{duration:120,layers:[{name:"Base",visible:true,opacity:1,pixels}]}],voxelModel:model};
  return Package.stringify(Guard.prepare(JSON.parse(JSON.stringify(value))),2);
}

if (require.main === module) {
  const model=character(), folder=process.argv[2]||path.resolve(__dirname,"../../examples");
  fs.mkdirSync(folder,{recursive:true});
  fs.writeFileSync(path.join(folder,"IK-Test-Character.pxbuild"),project(model));
  fs.writeFileSync(path.join(folder,"IK-Test-Character.py"),exporter(model).buildVoxelModeBlenderScript().script);
}
module.exports={character,exporter,project,schema};
