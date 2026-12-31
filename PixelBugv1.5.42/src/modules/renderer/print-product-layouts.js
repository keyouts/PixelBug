(() => {
  "use strict";
  // Frame assignments
  function invalid(message) { const error=new Error(message); error.name="PrintInputError"; return error; }
  function frameAssignments(value, cells, frameCount, active) {
    const text = String(value || "").trim();
    if (!text) return Array(cells).fill(active);
    if (text.length > 1024 || !/^\d+(?:\s*,\s*\d+)*$/.test(text)) throw invalid("Enter comma-separated Base frame numbers, starting at 1.");
    const frames = text.split(",").map(n => Number(n.trim()) - 1);
    if (frames.length > cells || frames.some(n => !Number.isSafeInteger(n) || n < 0 || n >= frameCount)) throw invalid("Sticker frame numbers must exist and fit the selected grid.");
    if (new Set(frames).size > 16) throw invalid("Use at most 16 different Base frames per sticker sheet.");
    return Array.from({ length: cells }, (_, i) => frames[i % frames.length]);
  }
  // Product geometry
  const isProduct = mode => ["tray", "mini-wallpaper", "mini-rug"].includes(mode);
  function tray(s) {
    const px = n => Math.max(1, Math.round(n * s.dpi));
    const w = px(s.productWidth), d = px(s.productDepth), h = px(s.productHeight), b = Math.round(s.bleed * s.dpi);
    const t = Math.max(1, Math.floor(Math.min(h, w / 3, d / 3) * .75));
    const x = b + h, y = b + h, r = x+w, q = y+d;
    const cut = [[x-t,b],[r+t,b],[r+t,y],[r+h,y],[r+h,q],[r+t,q],[r+t,q+h],[x-t,q+h],[x-t,q],[b,q],[b,y],[x-t,y]];
    const folds = [[[x,y],[r,y]],[[x,q],[r,q]],[[x,y],[x,q]],[[r,y],[r,q]],[[x,b],[x,y]],[[r,b],[r,y]],[[x,q],[x,q+h]],[[r,q],[r,q+h]]];
    const slits = [[[x-t,y],[x,y]],[[r,y],[r+t,y]],[[x-t,q],[x,q]],[[r,q],[r+t,q]]];
    return {width:w+2*h+2*b,height:d+2*h+2*b,cut,folds,slits,base:{x,y,w,h:d},wall:h,tab:t};
  }
  function miniature(s) {
    const ratio = s.miniScale === "24" ? 24 : 12;
    return {width:Math.max(1,Math.round(s.miniWidth/ratio*s.dpi)),height:Math.max(1,Math.round(s.miniHeight/ratio*s.dpi))};
  }
  function dimensions(s) { const {width,height} = s.mode === "tray" ? tray(s) : miniature(s); return {width,height}; }
  function path(ctx, points, closed = false, sx = 1, sy = 1, x = 0, y = 0) {
    points.forEach(([a,b],i) => i ? ctx.lineTo((a+x)*sx,(b+y)*sy) : ctx.moveTo((a+x)*sx,(b+y)*sy));
    if (closed) ctx.closePath();
  }
  // Artwork rendering
  function draw(ctx, source, s, contentOnly) {
    ctx.save(); ctx.imageSmoothingEnabled = s.resampleMode === "smooth";
    if (s.mode === "tray") {
      const l = tray(s); ctx.beginPath(); path(ctx,l.cut,true); ctx.clip();
      const {x,y,w,h} = l.base;
      const size = Math.max(1,Math.round(Math.min(w,h)*.8));
      ctx.drawImage(source,x+(w-size)/2,y+(h-size)/2,size,size);
      for (const [a,b,c,d] of [[x,y-l.wall,w,l.wall],[x,y+h,w,l.wall],[x-l.wall,y,l.wall,h],[x+w,y,l.wall,h]]) {
        const size = Math.max(1,Math.round(Math.min(c,d)*.8)); ctx.drawImage(source,a+(c-size)/2,b+(d-size)/2,size,size);
      }
    } else {
      const {width,height} = miniature(s);
      if (s.mode === "mini-rug") {
        const border = Math.max(1,Math.round(Math.min(width,height)*.08));
        if (!contentOnly) { ctx.fillStyle="#333"; ctx.fillRect(0,0,width,height); ctx.fillStyle="#fff";ctx.fillRect(border,border,Math.max(0,width-2*border),Math.max(0,height-2*border)); }
        ctx.drawImage(source,border,border,Math.max(1,width-2*border),Math.max(1,height-2*border));
      } else {
        const tile = Math.max(1,Math.round(s.artWidth*s.dpi));
        if (Math.ceil(width/tile)*Math.ceil(height/tile)>20000) throw new RangeError("Miniature repeat contains too many motifs. Increase Art Width.");
        for(let y=0;y<height;y+=tile) for(let x=0;x<width;x+=tile) ctx.drawImage(source,x,y,tile,tile);
      }
    }
    ctx.restore();
  }
  // Dieline output
  function drawTray(ctx,s,folds = false,sx=1,sy=1,offset={x:0,y:0}) {
    const l=tray(s); ctx.beginPath();
    if (folds) for (const points of l.folds) path(ctx,points,false,sx,sy,offset.x,offset.y);
    else { path(ctx,l.cut,true,sx,sy,offset.x,offset.y); for(const slit of l.slits) path(ctx,slit,false,sx,sy,offset.x,offset.y); }
    ctx.stroke();
  }
  function svg(s,stationery) {
    const l=tray(s), sheet=s.pageSize&&s.pageSize!=="none";
    const width=sheet?Math.round(s.pageWidth*s.dpi):l.width,height=sheet?Math.round(s.pageHeight*s.dpi):l.height;
    stationery.checkSize(width,height);
    const placements=sheet?stationery.sheetPlacements(l.width,l.height,s):[{x:0,y:0}];
    if(!placements.length) throw new Error("Tray does not fit the selected sheet.");
    const encode=(points,p,close)=>points.map(([x,y],i)=>`${i?"L":"M"}${x+p.x} ${y+p.y}`).join(" ")+(close?" Z":"");
    const cut=placements.flatMap(p=>[encode(l.cut,p,true),...l.slits.map(f=>encode(f,p,false))]).join(" ");
    const fold=placements.flatMap(p=>l.folds.map(f=>encode(f,p,false))).join(" ");
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${(width/s.dpi).toFixed(4)}in" height="${(height/s.dpi).toFixed(4)}in" viewBox="0 0 ${width} ${height}"><g fill="none" stroke-width="1"><path id="cut" stroke="#ff00ff" d="${cut}"/><path id="fold" stroke="#0055cc" stroke-dasharray="5 4" d="${fold}"/></g></svg>`;
  }
  const api=Object.freeze({frameAssignments,isProduct,tray,miniature,dimensions,draw,drawTray,svg});
  if(typeof globalThis!=="undefined") globalThis.PixelBugPrintProductLayouts=api;
  if(typeof module!=="undefined"&&module.exports) module.exports=api;
})();
