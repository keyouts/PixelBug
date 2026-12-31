(() => {
  "use strict";
  // Boundary tracing
  function trace(mask,w,h) {
    const edges=new Map();
    const key=(x,y)=>y*(w+1)+x;
    const add=(x,y,dir)=>{const k=key(x,y);edges.set(k,(edges.get(k)||0)|(1<<dir));};
    const dx=[1,0,-1,0],dy=[0,1,0,-1];
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) if(mask[y*w+x]) {
      if(!y||!mask[(y-1)*w+x]) add(x,y,0);
      if(x===w-1||!mask[y*w+x+1]) add(x+1,y,1);
      if(y===h-1||!mask[(y+1)*w+x]) add(x+1,y+1,2);
      if(!x||!mask[y*w+x-1]) add(x,y+1,3);
    }
    const paths=[];
    while(edges.size) {
      const [start,bits]=edges.entries().next().value;
      let x=start%(w+1),y=Math.floor(start/(w+1)),dir=[0,1,2,3].find(d=>bits&(1<<d));
      const points=[[x,y]]; let previous=dir;
      do {
        const k=key(x,y),remaining=edges.get(k)&~(1<<dir);
        if(remaining) edges.set(k,remaining); else edges.delete(k);
        if(dir!==previous) points.push([x,y]);
        previous=dir;x+=dx[dir];y+=dy[dir];
        if(key(x,y)===start) break;
        const next=edges.get(key(x,y))||0;
        dir=[(dir+1)%4,dir,(dir+3)%4,(dir+2)%4].find(d=>next&(1<<d));
        if(dir===undefined) throw new Error("Incomplete sticker contour.");
      } while(true);
      if(points.length>=3) paths.push(points);
    }
    return paths;
  }
  // Bleed expansion
  function expand(mask,w,h,radius) {
    const distance=new Float32Array(mask.length);
    for(let i=0;i<mask.length;i++) distance[i]=mask[i]?0:Infinity;
    const d=Math.SQRT2;
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
      const i=y*w+x;
      distance[i]=Math.min(distance[i],x?distance[i-1]+1:Infinity,y?distance[i-w]+1:Infinity,x&&y?distance[i-w-1]+d:Infinity,x<w-1&&y?distance[i-w+1]+d:Infinity);
    }
    for(let y=h-1;y>=0;y--) for(let x=w-1;x>=0;x--) {
      const i=y*w+x;
      distance[i]=Math.min(distance[i],x<w-1?distance[i+1]+1:Infinity,y<h-1?distance[i+w]+1:Infinity,x<w-1&&y<h-1?distance[i+w+1]+d:Infinity,x&&y<h-1?distance[i+w-1]+d:Infinity);
    }
    return Uint8Array.from(distance,v=>v<=radius?1:0);
  }
  function shape(source,s) {
    const art=Math.max(1,Math.round(s.artWidth*s.dpi)),bleed=Math.round(s.bleed*s.dpi),tile=art+2*bleed;
    if(s.stickerCutline==="rectangle") return {tile,paths:[[[0,0],[tile,0],[tile,tile],[0,tile]]]};
    const resolution=Math.max(1,Math.min(256,tile)), scale=tile/resolution;
    const c=source.ownerDocument.createElement("canvas");c.width=c.height=resolution;
    const ctx=c.getContext("2d",{willReadFrequently:true});ctx.imageSmoothingEnabled=true;
    const pad=Math.min(Math.floor((resolution-1)/2),Math.round(bleed/scale));const size=resolution-2*pad;
    ctx.drawImage(source,pad,pad,size,size);
    const data=ctx.getImageData(0,0,resolution,resolution).data;
    const mask=new Uint8Array(resolution*resolution);
    for(let i=0;i<mask.length;i++) mask[i]=data[i*4+3]>=16?1:0;
    const paths=trace(expand(mask,resolution,resolution,pad),resolution,resolution).map(loop=>loop.map(([x,y])=>[x*scale,y*scale]));
    return {tile,paths};
  }
  function layout(source,s) {
    const sources=s.stickerSources||[source],cache=new Map(),gap=Math.round(s.stickerGap*s.dpi),placements=[];
    const first=shape(sources[0],s),{tile,paths}=first;cache.set(sources[0],first);
    const margin=s.stickerFinish==="kiss"?Math.max(1,Math.round(s.dpi*.125)):0;
    for(let y=0;y<s.stickerRows;y++) for(let x=0;x<s.stickerCols;x++) {
      const cell=sources[(y*s.stickerCols+x)%sources.length];if(!cache.has(cell))cache.set(cell,shape(cell,s));
      placements.push({x:margin+x*(tile+gap),y:margin+y*(tile+gap),paths:cache.get(cell).paths});
    }
    return {tile,paths,placements,kiss:s.stickerFinish==="kiss",width:s.stickerCols*tile+(s.stickerCols-1)*gap+2*margin,height:s.stickerRows*tile+(s.stickerRows-1)*gap+2*margin};
  }
  function appendPath(ctx, paths, x = 0, y = 0) {
    for (const loop of paths) {
      loop.forEach(([a,b],i)=>i?ctx.lineTo(a+x,b+y):ctx.moveTo(a+x,b+y));
      ctx.closePath();
    }
  }
  function complexity(l) { return l.placements.reduce((n,p)=>n+p.paths.reduce((m,loop)=>m+loop.length,0),0); }
  function draw(ctx,l) {
    if(complexity(l)>500000) throw new RangeError("Sticker contour is too detailed. Reduce sticker count or simplify artwork.");
    ctx.beginPath();
    for(const {x,y,paths} of l.placements) appendPath(ctx,paths,x,y);
    ctx.stroke();
    if(l.kiss) {ctx.save();ctx.strokeStyle="#0055cc";ctx.beginPath();ctx.rect(.5,.5,l.width-1,l.height-1);ctx.stroke();ctx.restore();}
  }
  function svg(source,s) {
    const l=layout(source,s),stationery=globalThis.PixelBugPrintStationery;
    const sheet=s.pageSize&&s.pageSize!=="none";
    const width=sheet?Math.max(1,Math.round(s.pageWidth*s.dpi)):l.width,height=sheet?Math.max(1,Math.round(s.pageHeight*s.dpi)):l.height;
    stationery.checkSize(width,height);
    const pages=sheet?stationery.sheetPlacements(l.width,l.height,s):[{x:0,y:0}];
    if(!l.placements.some(p=>p.paths.length)) throw new Error("No visible artwork to trace.");
    if(!pages.length) throw new Error("Sticker layout does not fit the selected sheet.");
    if(complexity(l)*pages.length>500000) throw new RangeError("Sticker contour is too detailed. Reduce sticker count or simplify artwork.");
    const paths=[];
    for(const page of pages) for(const item of l.placements) for(const loop of item.paths) paths.push(loop.map(([x,y],i)=>`${i?"L":"M"}${(x+page.x+item.x).toFixed(2)} ${(y+page.y+item.y).toFixed(2)}`).join(" ")+" Z");
    const backing=l.kiss?`<path id="backing" d="${pages.map(p=>`M${p.x+.5} ${p.y+.5} H${p.x+l.width-.5} V${p.y+l.height-.5} H${p.x+.5} Z`).join(" ")}" fill="none" stroke="#0055cc" stroke-width="1" vector-effect="non-scaling-stroke"/>`:"";
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${(width/s.dpi).toFixed(4)}in" height="${(height/s.dpi).toFixed(4)}in" viewBox="0 0 ${width} ${height}"><path id="contours" d="${paths.join(" ")}" fill="none" stroke="#ff00ff" stroke-width="1" vector-effect="non-scaling-stroke"/>${backing}</svg>`;
  }
  const api=Object.freeze({trace,expand,shape,layout,appendPath,draw,svg});
  if(typeof globalThis!=="undefined") globalThis.PixelBugPrintContours=api;
  if(typeof module!=="undefined"&&module.exports) module.exports=api;
})();
