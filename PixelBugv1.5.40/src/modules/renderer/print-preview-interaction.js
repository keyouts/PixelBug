(() => {
  "use strict";
  // Resize geometry
  function resizeState(bounds,state,anchor,corner,point) {
    if(!bounds||!state||!anchor||!point||corner<0||corner>3)return null;
    const [signX,signY]=[[-1,-1],[1,-1],[1,1],[-1,1]][corner];
    const dx=point.x-anchor.x,dy=point.y-anchor.y,rotation=(Number(state.rotation)||0)*Math.PI/180;
    const cosine=Math.cos(rotation),sine=Math.sin(rotation),localX=dx*cosine+dy*sine,localY=-dx*sine+dy*cosine;
    const diagonalX=signX*bounds.width,diagonalY=signY*bounds.height,denominator=diagonalX**2+diagonalY**2;
    const projected=denominator>0?(localX*diagonalX+localY*diagonalY)/denominator:Number(state.scale)||1;
    const scale=Math.max(.1,Math.min(4,projected)),cx=diagonalX*scale/2,cy=diagonalY*scale/2;
    return {scale,x:anchor.x+cx*cosine-cy*sine-(bounds.x+bounds.width/2),y:anchor.y+cx*sine+cy*cosine-(bounds.y+bounds.height/2)};
  }
  // Gesture controller
  function create({canvas,window,workspace,getZoom,setZoom,getPan,setPan,getTool,getView,getLayer,handleAt,setCursor,history,redrawView,redrawLayer,announce}) {
    let drag=null,space=false;
    function cancel(resetSpace = true) {
      const prior=drag;drag=null;if(resetSpace)space=false;
      canvas.classList.remove("is-dragging","is-resizing");setCursor(-1);
      if(prior&&canvas.hasPointerCapture(prior.pointer))canvas.releasePointerCapture(prior.pointer);
    }
    canvas.addEventListener("wheel",e=>{e.preventDefault();setZoom(getZoom()+(e.deltaY<0?.25:-.25),true);},{passive:false});
    canvas.addEventListener("pointerdown",e=>{
      if(drag||![0,1].includes(e.button))return;
      const layer=getLayer(),corner=e.button===0&&!space?handleAt(e.clientX,e.clientY):-1;
      const corners=corner>=0?workspace.corners(layer.bounds,layer.state):[];
      const anchor=corners.length===4?corners[(corner+2)%4]:null;
      const mode=anchor?"resize":getTool()==="pan"||e.button===1||space||!layer.editable?"pan":"layer";
      drag={pointer:e.pointerId,mode,corner,anchor,id:layer.id,x:e.clientX,y:e.clientY,pan:getPan(),start:{...layer.state},bounds:layer.bounds&&{...layer.bounds},pushed:false};
      setCursor(anchor?corner:-1);canvas.classList.toggle("is-resizing",mode==="resize");canvas.classList.toggle("is-dragging",mode!=="resize");
      canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener("pointermove",e=>{
      if(!drag){setCursor(handleAt(e.clientX,e.clientY));return;}
      if(e.pointerId!==drag.pointer)return;
      const rect=canvas.getBoundingClientRect(),sx=canvas.width/Math.max(1,rect.width),sy=canvas.height/Math.max(1,rect.height);
      if(drag.mode==="pan"){setPan(drag.pan.x+(e.clientX-drag.x)*sx,drag.pan.y+(e.clientY-drag.y)*sy);redrawView();return;}
      const layer=getLayer(),view=getView();if(layer.id!==drag.id||!layer.editable||!layer.state||!view){cancel();return;}
      if(!drag.pushed){history();drag.pushed=true;}
      if(drag.mode==="resize") {
        const point=workspace.documentPoint(workspace.canvasPoint(e.clientX,e.clientY,rect,canvas.width,canvas.height),view);
        const next=resizeState(drag.bounds,drag.start,drag.anchor,drag.corner,point);if(next)Object.assign(layer.state,next);
      } else {
        let dx=(e.clientX-drag.x)*sx/Math.max(.0001,view.scale),dy=(e.clientY-drag.y)*sy/Math.max(.0001,view.scale);
        if(e.shiftKey){if(Math.abs(dx)>=Math.abs(dy))dy=0;else dx=0;}
        layer.state.x=Math.round((Number(drag.start.x)||0)+dx);layer.state.y=Math.round((Number(drag.start.y)||0)+dy);
      }
      redrawLayer();
    });
    canvas.addEventListener("pointerleave",()=>{if(!drag)setCursor(-1);});
    canvas.addEventListener("pointerup",e=>{
      if(!drag||drag.pointer!==e.pointerId)return;
      const {mode,id}=drag,layer=getLayer();cancel(false);
      if(layer.id===id&&layer.state){if(mode==="layer")announce(`${layer.name} moved to X ${Math.round(layer.state.x)} and Y ${Math.round(layer.state.y)}.`);if(mode==="resize")announce(`${layer.name} resized to ${Math.round(layer.state.scale*100)} percent.`);}
      setCursor(handleAt(e.clientX,e.clientY));
    });
    canvas.addEventListener("pointercancel",e=>{if(drag?.pointer===e.pointerId)cancel();});
    canvas.addEventListener("lostpointercapture",e=>{if(drag?.pointer===e.pointerId)cancel();});
    canvas.addEventListener("keydown",e=>{
      if(e.key===" "){space=true;e.preventDefault();return;}
      const layer=getLayer();if(!layer.editable||!layer.state||!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key))return;
      e.preventDefault();history();const n=e.shiftKey?10:1;
      if(e.key==="ArrowLeft")layer.state.x-=n;if(e.key==="ArrowRight")layer.state.x+=n;if(e.key==="ArrowUp")layer.state.y-=n;if(e.key==="ArrowDown")layer.state.y+=n;redrawLayer();
    });
    canvas.addEventListener("blur",()=>{space=false;});
    window.addEventListener("blur",cancel);window.addEventListener("keyup",e=>{if(e.key===" ")space=false;});
    return Object.freeze({cancel});
  }
  const api=Object.freeze({create,resizeState});
  if(typeof globalThis!=="undefined")globalThis.PixelBugPrintPreviewInteraction=api;
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
})();
