"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const path=require("node:path");
const fs=require("node:fs");
const layouts=require("../src/modules/renderer/print-product-layouts");
const stationery=require("../src/modules/renderer/print-stationery");
const contours=require("../src/modules/renderer/print-contours");
const collections=require("../src/modules/renderer/print-collections");
const interaction=require("../src/modules/renderer/print-preview-interaction");
const workspace=require("../src/modules/renderer/print-workspace");
const template=require("../src/modules/renderer/print-template");
const gpu=require("../src/modules/renderer/voxel-preview-gpu");
const {decodePsdTemplateAsync}=require("../src/main/psd-worker-client");
const settings={dpi:100,artWidth:1,bleed:.1,stickerGap:.2,stickerCols:2,stickerRows:1,productWidth:2,productDepth:3,productHeight:.5,miniWidth:48,miniHeight:36,miniScale:"12",pageSize:"none",stickerCutline:"rectangle"};
test("frame sequences are bounded, repeat in reading order and reject missing frames",()=>{
  assert.deepEqual(layouts.frameAssignments("2, 1, 3",5,3,0),[1,0,2,1,0]);
  assert.deepEqual(layouts.frameAssignments("",3,3,2),[2,2,2]);
  for(const value of ["0","1.5","1,,2","4","1,2,3,1","9".repeat(1025)])assert.throws(()=>layouts.frameAssignments(value,3,3,0));
  assert.throws(()=>layouts.frameAssignments(Array.from({length:17},(_,i)=>i+1).join(","),17,17,0),/16 different/);
});
test("kiss-cut backing has clearance and shares physical canvas dimensions",()=>{
  const s={...settings,mode:"sticker",stickerFinish:"kiss"},d=stationery.dimensions(s),l=contours.layout(null,s);
  assert.equal(d.width,l.width);assert.equal(d.height,l.height);
  assert.equal(l.placements[0].x,13);assert.equal(l.placements[1].x,153);
  const svg=contours.svg(null,s);assert.match(svg,/id="contours"/);assert.match(svg,/id="backing"/);assert.match(svg,/M0.5 0.5 H285.5 V145.5 H0.5 Z/);
});
test("tray cut and score lines remain bounded and distinct",()=>{
  const s={...settings,mode:"tray"},l=layouts.tray(s);
  assert.deepEqual(stationery.dimensions(s),{width:320,height:420});
  assert.equal(l.slits.length,4);assert.equal(l.folds.length,8);
  for(const [x,y] of [...l.cut,...l.folds.flat(),...l.slits.flat()])assert.ok(x>=0&&y>=0&&x<=l.width&&y<=l.height);
  const svg=layouts.svg(s,stationery);assert.match(svg,/id="cut"/);assert.match(svg,/id="fold"/);assert.match(svg,/viewBox="0 0 320 420"/);
  assert.throws(()=>layouts.svg({...s,pageSize:"custom",pageWidth:1,pageHeight:1,pageMargin:.1},stationery),/does not fit/);
});
test("miniature dimensions follow physical scale",()=>{
  assert.deepEqual(layouts.miniature(settings),{width:400,height:300});
  assert.deepEqual(layouts.miniature({...settings,miniScale:"24"}),{width:200,height:150});
});
test("collection records use a bounded settings allowlist",()=>{
  const data=JSON.parse('{"name":" <b>Product</b> ","settings":{"print-dpi":"300","print-repeat":"tray","__proto__":{"polluted":true},"print-template-input":"/private/path","print-sticker-frames":"1,2"}}');
  const result=collections.normalize([data]);assert.deepEqual(result,[{name:"<b>Product</b>",settings:{"print-repeat":"tray","print-dpi":"300","print-sticker-frames":"1,2"}}]);
  assert.equal({}.polluted,undefined);assert.equal(collections.normalize(Array(30).fill(data)).length,24);
  assert.deepEqual(collections.normalize([{name:"x",settings:{"print-sticker-frames":"1".repeat(1025)}}])[0].settings,{});
});
test("resizing keeps the opposite corner anchored including rotated layers",()=>{
  const bounds={x:0,y:0,width:100,height:80},state={scale:1,rotation:30,x:0,y:0};
  const corners=workspace.corners(bounds,state),anchor=corners[0],opposite=corners[2];
  const next=interaction.resizeState(bounds,state,anchor,2,{x:anchor.x+(opposite.x-anchor.x)*2,y:anchor.y+(opposite.y-anchor.y)*2});
  assert.ok(Math.abs(next.scale-2)<1e-8);const fixed=workspace.corners(bounds,{...state,...next})[0];
  assert.ok(Math.hypot(fixed.x-anchor.x,fixed.y-anchor.y)<1e-8);
});
test("template import rejects oversize input before reads and oversized decoded PSD before canvas allocation",async()=>{
  let read=false;
  await assert.rejects(template.load({name:"x.png",size:template.MAX_IMAGE_BYTES+1,arrayBuffer:()=>{read=true;}},{}),RangeError);assert.equal(read,false);
  await assert.rejects(template.load({name:"x.psd",size:10,arrayBuffer:async()=>new ArrayBuffer(10)},{decodePsd:async()=>({width:20000,height:20000,rgba:new ArrayBuffer(0)}),checkSize:stationery.checkSize,document:{createElement:()=>{throw Error("allocated");}}}),RangeError);
});
test("PNG header dimensions reject oversized raster inputs before image decode",()=>{
  const bytes=new Uint8Array(24);bytes.set([137,80,78,71,13,10,26,10]);const view=new DataView(bytes.buffer);view.setUint32(8,13);view.setUint32(12,0x49484452);view.setUint32(16,20000);view.setUint32(20,20000);
  assert.throws(()=>template.checkRasterHeader(bytes,stationery.checkSize),RangeError);
});
test("PSD worker concurrency is bounded and releases slots after timeout",async()=>{
  const opts={workerPath:path.join(__dirname,"fixtures","idle-worker.js"),timeoutMs:150};
  const first=assert.rejects(decodePsdTemplateAsync(new ArrayBuffer(1),opts),/timed out/);
  const second=assert.rejects(decodePsdTemplateAsync(new ArrayBuffer(1),opts),/timed out/);
  await assert.rejects(decodePsdTemplateAsync(new ArrayBuffer(1),opts),/Too many/);
  await Promise.all([first,second]);await assert.rejects(decodePsdTemplateAsync(new ArrayBuffer(1),opts),/timed out/);
});
function fakeGl(link=true){
  const calls=[];let i=0;
  const gl={VERTEX_SHADER:1,FRAGMENT_SHADER:2,COMPILE_STATUS:3,LINK_STATUS:4,isContextLost:()=>false,createShader:()=>++i,shaderSource(){},compileShader(){},getShaderParameter:()=>true,deleteShader:id=>calls.push(["shader",id]),createProgram:()=>++i,attachShader(){},linkProgram(){},getProgramParameter:()=>link,getAttribLocation:()=>0,createBuffer:()=>++i,deleteProgram:id=>calls.push(["program",id]),deleteBuffer:id=>calls.push(["buffer",id])};
  return {gl,calls,canvas:{getContext:()=>gl}};
}
test("GPU resource initialization releases shaders and failed programs",()=>{
  const good=fakeGl(),state=gpu.create(good.canvas);assert.ok(state);assert.deepEqual(good.calls,[["shader",1],["shader",2]]);gpu.dispose(state);assert.deepEqual(good.calls.slice(2),[["buffer",4],["program",3]]);
  const bad=fakeGl(false);assert.equal(gpu.create(bad.canvas),null);assert.deepEqual(bad.calls,[["shader",1],["shader",2],["program",3]]);
});
test("new print inputs have explicit labels and valid descriptions",()=>{
  const html=fs.readFileSync(path.join(__dirname,"../src/index.html"),"utf8");
  for(const id of ["print-sticker-frames","print-sticker-finish","print-product-width","print-product-depth","print-product-height","print-mini-scale","print-mini-width","print-mini-height","print-collection-name","print-collection-select"]){assert.ok(html.includes(`for="${id}"`));assert.ok(html.includes(`id="${id}"`));}
  assert.match(html,/id="print-collection-status" role="status" aria-live="polite"/);
});
