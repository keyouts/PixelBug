(() => {
  "use strict";
  const isStationery = mode => ["bookmark", "topper", "stationery"].includes(mode);
  const count = value => Math.max(1, Math.min(12, Math.round(Number(value) || 3)));
  const px = (inches, dpi) => Math.round(inches * dpi);
  function checkSize(width, height) {
    if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1 || width > 16384 || height > 16384 || width * height > 32000000) {
      throw new RangeError("Print canvas exceeds the 32 million pixel or 16,384 pixel dimension limit. Reduce DPI or dimensions.");
    }
  }
  function checkBudget(art, page, layerCount, hasCutline) {
    checkSize(art.width, art.height); checkSize(page.width, page.height);
    const artPixels = art.width * art.height, pagePixels = page.width * page.height;
    const estimated = pagePixels * (2 + layerCount + Number(hasCutline)) + artPixels * (1 + Number(hasCutline));
    if (estimated > 64000000) throw new RangeError("Print layers exceed the workspace pixel budget. Reduce DPI, dimensions or imported layers.");
  }
  function stickerBackingMargin(s) { return s.stickerFinish === "kiss" ? Math.max(1,px(.125,s.dpi)) : 0; }
  function dimensions(s) {
    if (globalThis.PixelBugPrintProductLayouts?.isProduct(s.mode)) return globalThis.PixelBugPrintProductLayouts.dimensions(s);
    const a = Math.max(1, px(s.artWidth, s.dpi)), b = px(s.bleed, s.dpi), g = px(s.stickerGap, s.dpi), t = a + 2 * b;
    if (["washi", "stamp-washi"].includes(s.mode)) return { width: Math.max(1, px(s.stripWidth, s.dpi)), height: Math.max(1, px(s.stripHeight, s.dpi)) };
    if (s.mode === "tile") return { width: count(s.patternCols) * a + 2*b, height: count(s.patternRows) * a + 2*b };
    if (s.mode === "sticker") { const m=2*stickerBackingMargin(s); return { width: count(s.stickerCols)*t + (count(s.stickerCols)-1)*g + m, height: count(s.stickerRows)*t + (count(s.stickerRows)-1)*g + m }; }
    if (s.mode === "memo") return { width:t, height: Math.max(1, px(s.memoHeight, s.dpi)) };
    if (s.mode === "bookmark") return { width:t, height:3*a+2*b };
    if (s.mode === "topper") return { width:2*a+2*b, height:2*a+2*b };
    if (s.mode === "stationery") return { width:3*a+4*b, height:3*a+4*b };
    return { width:t, height:t };
  }
  function patternTiles(style, cols, rows, size) {
    const tiles = [];
    for (let col = 0; col < cols; col++) for (let row = -1; row < rows; row++) {
      if (style === "half-drop") { tiles.push({ x:col*size, y:row*size+(col%2)*size/2, flipX:false, flipY:false }); continue; }
      if (row < 0) continue;
      const offset = style === "brick" && row%2 ? size/2 : 0;
      if (offset && col === 0) tiles.push({x:-size+offset,y:row*size,flipX:false,flipY:false});
      tiles.push({x:col*size+offset,y:row*size,flipX:style === "mirror" && col%2===1,flipY:style === "mirror" && row%2===1});
    }
    return tiles.filter(t => t.x+size>0 && t.y+size>0 && t.x<cols*size && t.y<rows*size);
  }
  function drawTile(ctx, source, x, y, size, flipX = false, flipY = false) {
    ctx.save(); ctx.translate(x+(flipX?size:0), y+(flipY?size:0)); ctx.scale(flipX?-1:1,flipY?-1:1);
    ctx.drawImage(source,0,0,size,size); ctx.restore();
  }
  function drawPattern(ctx, source, s, bleed, size) {
    const cols=count(s.patternCols), rows=count(s.patternRows);
    ctx.save(); ctx.imageSmoothingEnabled=s.resampleMode==="smooth";
    ctx.translate(bleed,bleed); ctx.beginPath(); ctx.rect(0,0,cols*size,rows*size); ctx.clip();
    for (const t of patternTiles(s.patternStyle,cols,rows,size)) drawTile(ctx,source,t.x,t.y,size,t.flipX,t.flipY);
    ctx.restore();
  }
  function drawWashi(ctx, source, s, width, size) {
    ctx.save(); ctx.imageSmoothingEnabled=s.resampleMode==="smooth";
    for (let x=0,i=0;x<width;x+=size,i++) drawTile(ctx,source,x,0,size,s.patternStyle==="mirror" && i%2===1);
    ctx.restore();
  }
  function stationeryPieces(s) {
    const a=Math.max(1,px(s.artWidth,s.dpi)), b=px(s.bleed,s.dpi);
    if (s.mode==="bookmark") return [{x:b,y:b,w:a,h:3*a,kind:"bookmark"}];
    if (s.mode==="topper") return [{x:b,y:b,w:2*a,h:2*a,kind:"topper"}];
    return [{x:b,y:b,w:a,h:3*a,kind:"bookmark"},{x:a+3*b,y:b,w:2*a,h:2*a,kind:"card"},{x:a+3*b,y:2*a+3*b,w:2*a,h:a,kind:"tag"}];
  }
  function drawStationery(ctx, source, s, contentOnly) {
    ctx.save(); ctx.imageSmoothingEnabled=s.resampleMode==="smooth";
    for (const p of stationeryPieces(s)) {
      if (!contentOnly && s.mode === "stationery") {
        ctx.strokeStyle="#aaa"; ctx.lineWidth=Math.max(1,s.dpi/300); ctx.strokeRect(p.x+0.5,p.y+0.5,Math.max(0,p.w-1),Math.max(0,p.h-1));
      }
      const size=Math.max(1,Math.floor(Math.min(p.w,p.h)*0.8));
      const x=p.x+(p.w-size)/2;
      if (p.kind==="bookmark") {
        for (let i=0;i<3;i++) drawTile(ctx,source,x,p.y+(i+0.5)*p.h/3-size/2,size,i%2===1);
      } else if (p.kind==="topper") {
        const frontSize=Math.max(1,Math.floor(Math.min(p.w,p.h/2)*0.8));
        drawTile(ctx,source,p.x+(p.w-frontSize)/2,p.y+p.h*0.75-frontSize/2,frontSize);
      } else drawTile(ctx,source,x,p.y+(p.h-size)/2,size);
    }
    ctx.restore();
  }
  function sheetPlacements(artWidth, artHeight, s) {
    const width=Math.max(1,px(s.pageWidth,s.dpi)),height=Math.max(1,px(s.pageHeight,s.dpi)),margin=px(s.pageMargin,s.dpi);
    const gap=Math.max(0,px(s.mode==="sticker"?s.stickerGap:0.2,s.dpi));
    const placements=[]; const single=["washi","stamp-washi","memo","stationery"].includes(s.mode);
    if (artWidth<1||artHeight<1) return placements;
    for (let y=margin;y+artHeight<=height-margin&&placements.length<500;y+=artHeight+gap) {
      for (let x=margin;x+artWidth<=width-margin&&placements.length<500;x+=artWidth+gap) {
        placements.push({x,y}); if (single) return placements;
      }
    }
    return placements;
  }
  const api=Object.freeze({isStationery,checkSize,checkBudget,stickerBackingMargin,dimensions,patternTiles,drawPattern,drawWashi,stationeryPieces,drawStationery,sheetPlacements});
  if (typeof globalThis!=="undefined") globalThis.PixelBugPrintStationery=api;
  if (typeof module!=="undefined"&&module.exports) module.exports=api;
})();
