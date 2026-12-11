"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const stationery = require("../src/modules/renderer/print-stationery");
const contours = require("../src/modules/renderer/print-contours");
const settings = { dpi: 100, artWidth: 1, bleed: .1, stickerGap: .2, stickerCols: 2, stickerRows: 3, patternCols: 4, patternRows: 2, pageWidth: 8.5, pageHeight: 11, pageMargin: .25 };
test("pattern layout dimensions and even grid coverage", () => {
  assert.deepEqual(stationery.dimensions({...settings,mode:"tile"}), {width:420,height:220});
  for (const style of ["straight","half-drop","brick","mirror"]) {
    const tiles = stationery.patternTiles(style,4,2,10);
    for(let y=.5;y<20;y++) for(let x=.5;x<40;x++) assert.equal(tiles.filter(t=>x>=t.x&&x<t.x+10&&y>=t.y&&y<t.y+10).length,1,`${style} at ${x},${y}`);
  }
  const mirrored = stationery.patternTiles("mirror",2,2,10);
  assert.ok(mirrored.some(t=>t.x===10&&t.y===10&&t.flipX&&t.flipY));
});
test("stationery presets have bounded nonoverlapping pieces", () => {
  for (const mode of ["bookmark","topper","stationery"]) {
    const s={...settings,mode}; const d=stationery.dimensions(s); const pieces=stationery.stationeryPieces(s);
    for(const p of pieces) assert.ok(p.x>=0&&p.y>=0&&p.x+p.w<=d.width&&p.y+p.h<=d.height);
    for(let i=0;i<pieces.length;i++) for(let j=i+1;j<pieces.length;j++) {
      const a=pieces[i],b=pieces[j]; assert.ok(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y);
    }
  }
  assert.deepEqual(stationery.dimensions({...settings,mode:"topper"}), {width:220,height:220});
});
test("sheet placement uses consistent physical margin and gap", () => {
  const s={...settings,mode:"sticker",pageWidth:4,pageHeight:3};
  assert.deepEqual(stationery.sheetPlacements(120,120,s),[{x:25,y:25},{x:165,y:25}]);
  assert.deepEqual(stationery.sheetPlacements(400,200,s),[]);
});
test("canvas and aggregate pixel budgets reject oversized print requests", () => {
  assert.throws(()=>stationery.checkSize(16000,16000),RangeError);
  assert.throws(()=>stationery.checkSize(17000,1),RangeError);
  assert.throws(()=>stationery.checkBudget({width:4000,height:4000},{width:4000,height:4000},3,true),RangeError);
  assert.doesNotThrow(()=>stationery.checkBudget({width:600,height:600},{width:2550,height:3300},1,true));
});
test("contour trace produces closed polygon corners and separate diagonal components", () => {
  assert.deepEqual(contours.trace(Uint8Array.of(1,1,1,1),2,2),[[[0,0],[2,0],[2,2],[0,2]]]);
  assert.equal(contours.trace(Uint8Array.of(1,0,0,1),2,2).length,2);
  assert.deepEqual(contours.trace(new Uint8Array(4),2,2),[]);
  assert.equal(contours.trace(Uint8Array.of(1,1,1,1,0,1,1,1,1),3,3).length,2);
});
test("contour expansion stays bounded and preserves an empty mask", () => {
  const m=Uint8Array.of(0,0,0,0,1,0,0,0,0);
  assert.deepEqual([...contours.expand(m,3,3,1)],[0,1,0,1,1,1,0,1,0]);
  assert.deepEqual([...contours.expand(new Uint8Array(9),3,3,2)],Array(9).fill(0));
});
test("rectangle SVG repeats closed contours at the same physical sheet positions", () => {
  const s={...settings,mode:"sticker",stickerCutline:"rectangle",pageSize:"custom",pageWidth:4,pageHeight:5,stickerCols:2,stickerRows:2};
  const svg=contours.svg(null,s);
  assert.match(svg,/viewBox="0 0 400 500"/);
  assert.match(svg,/M25\.00 25\.00 L145\.00 25\.00/);
  assert.equal((svg.match(/ Z/g)||[]).length,4);
});
test("print control markup associates names and hidden descriptions", () => {
  const html=fs.readFileSync(path.join(__dirname,"../src/index.html"),"utf8");
  for(const id of ["print-pattern-style","print-pattern-cols","print-pattern-rows","print-sticker-cutline"]) {
    assert.ok(html.includes(`for="${id}"`)); assert.ok(html.includes(`id="${id}"`));
  }
  assert.match(html,/class="sr-only" id="print-pattern-help"/);
  assert.match(html,/aria-describedby="print-info" aria-label="Print production preview"/);
});
