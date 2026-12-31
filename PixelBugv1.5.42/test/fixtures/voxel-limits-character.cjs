"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { character, exporter, project } = require("./voxel-ik-character.cjs");

// Test character
const model = character();
model.sourceId = "pixelbug-ik-fk-limits-test";
model.armature.name = "IK FK Limits Test";
model.armature.ikChains[0].enabled = false;
model.armature.bones.find(bone => bone.id === "bone-shin-l").rotationLimits = { x:{min:-35,max:45}, y:{min:0,max:0}, z:{min:0,max:0} };
model.armature.bones.find(bone => bone.id === "bone-shin-r").rotationLimits = { x:{min:-10,max:10}, y:{min:0,max:0}, z:{min:0,max:0} };
const folder = process.argv[2] || path.resolve(__dirname,"../../examples");
fs.mkdirSync(folder,{recursive:true});
fs.writeFileSync(path.join(folder,"IK-FK-Limits-Test.pxbuild"),project(model));
fs.writeFileSync(path.join(folder,"IK-FK-Limits-Test.py"),exporter(model).buildVoxelModeBlenderScript().script);
