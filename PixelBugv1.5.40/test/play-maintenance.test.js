"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const session=require("../src/modules/play-session-state.js");
const images=require("../src/modules/play-custom-asset-import.js");
const input=require("../src/modules/renderer/play-input-controller.js");
const exporter=require("../src/modules/tiny-game-export.js");
const modes={a:"sidescroller",b:"voxel3d",c:"sidescroller"};
const base={sceneId:"a",mode:"sidescroller",variables:{line:"$& $$ $` $'"},inventory:["key"]};

test("save limits apply to the serialized UTF-8 envelope in both directions",()=>{
  const valid={...base,variables:{line:"雪😀\\\"".repeat(30)}};
  assert.deepEqual(session.unpackSave(session.packSave(valid,modes),modes),session.snapshot(valid,modes));
  const oversized={...base,queue:Array.from({length:40},(_,i)=>({id:String(i),seen:Array(100).fill("\\".repeat(25))}))};
  assert.throws(()=>session.packSave(oversized,modes),/size limit/);
  const unicode={...base,queue:Array.from({length:40},(_,i)=>({id:String(i),seen:Array(100).fill("雪".repeat(30))}))};
  assert.throws(()=>session.packSave(unicode,modes),/size limit/);
});
test("hybrid handoffs validate source, destination, coordinates and bounded values",()=>{
  const raw={sceneId:"b",snapshot:base,variables:JSON.parse('{"__proto__":"bad","line":"$& $$"}'),inventory:["key","key"],entry:{x:0,z:4},randomState:42};
  const result=session.handoff(raw,modes,"a");
  assert.deepEqual(result.variables,{line:"$& $$"});assert.deepEqual(result.inventory,["key"]);assert.deepEqual(result.entry,{x:0,z:4});
  assert.throws(()=>session.handoff({...raw,entry:{x:Infinity}},modes,"a"),/coordinate/);
  assert.throws(()=>session.handoff({...raw,sceneId:"c"},modes,"a"),/destination/);
  assert.throws(()=>session.handoff(raw,modes,"c"),/source/);
  assert.throws(()=>session.handoff({...raw,checkpoint:{sceneId:"missing"}},modes,"a"),/checkpoint/);
});
test("predecode dimensions reject oversized and truncated image headers",()=>{
  const png=Buffer.alloc(24);Buffer.from([137,80,78,71,13,10,26,10]).copy(png);png.writeUInt32BE(13,8);png.write("IHDR",12);png.writeUInt32BE(32,16);png.writeUInt32BE(16,20);
  assert.deepEqual(images.imageDimensions(png),{width:32,height:16,format:"png"});png.writeUInt32BE(65535,16);assert.throws(()=>images.imageDimensions(png),/dimensions/);
  assert.throws(()=>images.imageDimensions(png.subarray(0,12)),/dimensions/);
  const jpeg=Buffer.from([255,216,255,192,0,11,8,0,16,0,32,1,1,17,0,255,217]);
  assert.deepEqual(images.imageDimensions(jpeg),{width:32,height:16,format:"jpeg"});
  const webp=Buffer.alloc(30);webp.write("RIFF");webp.writeUInt32LE(22,4);webp.write("WEBPVP8X",8);webp.writeUInt32LE(10,16);webp[24]=31;webp[27]=15;
  assert.deepEqual(images.imageDimensions(webp),{width:32,height:16,format:"webp"});
});
test("announcements update meaningful events without repeating unchanged frames",()=>{
  const changes=[],regions={};const document={getElementById(id){return regions[id]||=(Object.defineProperty({},"textContent",{set(value){changes.push([id,value]);}}));}};
  const announcer=session.createAnnouncer(document,"access-");
  const state={scene:"Forest",dialogue:"Guide: Welcome",inventory:[]};
  announcer.observe(state);const count=changes.length;announcer.observe(state);assert.equal(changes.length,count);
  announcer.observe({...state,inventory:["key"]});assert.deepEqual(changes.at(-1),["access-inventory","Acquired: key"]);
  announcer.observe({...state,inventory:[]});assert.deepEqual(changes.at(-1),["access-inventory","Removed or used: key"]);
});
test("export preferences preserve defaults and apply valid keyboard changes",()=>{
  const prefs=input.preferences({bindings:{left:"KeyJ",right:"KeyJ",jump:"KeyA"},dialogueSpeed:0,reduceMotion:true});
  assert.deepEqual(prefs.bindings,{left:"KeyJ"});assert.equal(input.actionFor("KeyJ",prefs),"left");assert.equal(input.actionFor("KeyA",prefs),"");
  assert.equal(input.directions({KeyJ:true},{},false,prefs).left,true);assert.equal(input.directions({KeyJ:true},{},true,prefs).left,false);
  assert.equal(prefs.dialogueSpeed,0);assert.equal(prefs.reduceMotion,true);
});
test("export uses per-document script nonces and stable explicit project identity",()=>{
  const data={title:"Game",projectId:"project-12345678",playMode:{worldType:"sidescroller",scenes:[{id:"a",worldType:"sidescroller"},{id:"b",worldType:"voxel3d"}]}};
  const html=exporter.buildTinyGameHtml(data),nonce=html.match(/script-src 'nonce-([a-f0-9]+)'/)[1];
  assert.match(html,new RegExp('<script nonce="'+nonce+'">'));assert.doesNotMatch(html,/script-src 'unsafe-inline'/);assert.match(html,/SESSION_PROJECT_ID="project-12345678"/);
  assert.match(html,/bridgeGeneration/);assert.match(html,/access-inventory/);assert.match(html,/game-controls-dialog/);
  assert.notEqual(nonce,exporter.buildTinyGameHtml(data).match(/script-src 'nonce-([a-f0-9]+)'/)[1]);
});

test("player preferences persist independently for editor and game identities",()=>{
  const data=new Map(),win={localStorage:{getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)}};
  const expected={bindings:{right:"KeyL"},reduceMotion:true,dialogueSpeed:0};
  assert.equal(input.savePreferences(win,"project-a",expected),true);
  assert.deepEqual(input.loadPreferences(win,"project-a"),expected);
  assert.deepEqual(input.loadPreferences(win,"project-b",true),{bindings:{},reduceMotion:true,dialogueSpeed:22});
  assert.match(input.helpText(expected,true),/L move/);
  assert.doesNotMatch(input.helpText(expected),/KeyL/);
  const blocked={get localStorage(){throw new Error("Storage unavailable");}};
  assert.equal(input.savePreferences(blocked,"project-a",expected),false);
  assert.deepEqual(input.loadPreferences(blocked,"project-a",true),{bindings:{},reduceMotion:true,dialogueSpeed:22});
});
