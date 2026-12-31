(() => {
  "use strict";
  // Layer presentation
  function render({document,list,ids,active,states,name,kind,select,toggle}) {
    const focused = list.contains(document.activeElement) ? document.activeElement : null;
    const priorId = focused?.dataset.layerId, priorAction = focused?.dataset.layerAction;
    list.replaceChildren();
    let restore = null;
    for(const id of ids) {
      const state=states[id]; if(!state)continue;
      const label=name(id), type=kind(id);
      const row=document.createElement("div");row.className=`print-layer-row${id===active?" is-active":""}`;row.setAttribute("role","listitem");
      const button=(action,cls,pressed,accessible,callback)=>{
        const node=document.createElement("button");node.type="button";node.className=cls;node.dataset.layerId=id;node.dataset.layerAction=action;
        node.setAttribute("aria-pressed",String(pressed));node.setAttribute("aria-label",accessible);node.addEventListener("click",()=>callback(id));
        if(id===priorId&&action===priorAction)restore=node;return node;
      };
      const visibility=button("visibility","print-layer-visibility",!!state.visible,`${state.visible?"Hide":"Show"} ${label} layer`,toggle);visibility.textContent=state.visible?"●":"○";
      const selection=button("select","print-layer-select",id===active,`Select ${label} layer, ${type.toLowerCase()}, ${state.visible?"visible":"hidden"}`,select);
      const title=document.createElement("span");title.textContent=label;
      const detail=document.createElement("span");detail.className="print-layer-kind";detail.textContent=type;
      selection.append(title,detail);row.append(visibility,selection);list.append(row);
    }
    restore?.focus({preventScroll:true});
  }
  const api=Object.freeze({render});
  if(typeof globalThis!=="undefined")globalThis.PixelBugPrintLayerPanel=api;
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
})();
