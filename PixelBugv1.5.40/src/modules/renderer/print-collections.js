(() => {
  "use strict";
  const KEY="pixelbug.print.collections.v1", MAX=24;
  // Settings allowlist
  const ids=Object.freeze(["print-repeat","print-dpi","print-width","print-bleed","print-safe","print-page-size","print-page-width","print-page-height","print-page-margin","print-resample-mode","print-pattern-style","print-pattern-cols","print-pattern-rows","print-strip-width","print-strip-height","print-sticker-cols","print-sticker-rows","print-sticker-gap","print-sticker-cutline","print-sticker-finish","print-sticker-frames","print-memo-height","print-product-width","print-product-depth","print-product-height","print-mini-scale","print-mini-width","print-mini-height","print-stamp-curl-spacing","print-stamp-curl-depth","print-stamp-edge-difference","print-stamp-teeth","print-stamp-roundness","print-stamp-mirror-vertical"]);
  function normalize(raw) {
    if(!Array.isArray(raw)) return [];
    return raw.slice(0,MAX).filter(v=>v&&typeof v.name==="string"&&v.name.trim()&&v.settings&&typeof v.settings==="object").map(v=>({name:v.name.trim().slice(0,60),settings:Object.fromEntries(ids.filter(id=>Object.hasOwn(v.settings,id)&&typeof v.settings[id]==="string"&&v.settings[id].length<=1024).map(id=>[id,v.settings[id]]))}));
  }
  // Collection controller
  function create({document,storage,onApply,announce}) {
    const el=id=>document.getElementById(id), select=el("print-collection-select"), name=el("print-collection-name");
    let entries=[];
    try { const raw=storage.getItem(KEY); if(raw&&raw.length<=150000) entries=normalize(JSON.parse(raw)); } catch { entries=[]; }
    function render(index=-1) {
      select.replaceChildren();
      const empty=document.createElement("option");empty.value="";empty.textContent="Choose a saved product";select.append(empty);
      entries.forEach((entry,i)=>{const option=document.createElement("option");option.value=String(i);option.textContent=entry.name;select.append(option);});
      select.value=index>=0?String(index):"";
      el("print-collection-load").disabled=el("print-collection-delete").disabled=select.value==="";
    }
    function commit(next,index,message) {
      try { storage.setItem(KEY,JSON.stringify(next)); } catch { announce("Product settings could not be saved locally.");return; }
      entries=next;render(index);announce(message);
    }
    select.addEventListener("change",()=>{const index=select.value===""?-1:Number(select.value);render(index);if(index>=0)name.value=entries[index].name;});
    el("print-collection-save").addEventListener("click",()=>{
      const label=name.value.trim().slice(0,60);if(!label){announce("Enter a product name first.");name.focus();return;}
      const settings=Object.fromEntries(ids.flatMap(id=>{const node=el(id);return node?[[id,node.type==="checkbox"?String(node.checked):node.value.slice(0,1024)]]:[];}));
      const index=entries.findIndex(v=>v.name===label);const next=entries.slice();
      if(index<0&&next.length>=MAX){announce("Delete a saved product before adding another (24 maximum).");return;}
      const target=index<0?next.length:index;next[target]={name:label,settings};commit(next,target,`Saved ${label}.`);
    });
    el("print-collection-load").addEventListener("click",()=>{
      if(select.value==="")return;const entry=entries[Number(select.value)];if(!entry)return;
      for(const [id,value] of Object.entries(entry.settings)) {
        const node=el(id);if(!node)continue;
        if(node.type==="checkbox")node.checked=value==="true";
        else if(node.tagName==="SELECT"){if(Array.from(node.options).some(o=>o.value===value))node.value=value;}
        else if(node.type==="number"||node.type==="range"){const n=Number(value);if(value!==""&&Number.isFinite(n))node.value=String(Math.min(Number(node.max||n),Math.max(Number(node.min||n),n)));}
        else node.value=value;
      }
      onApply();announce(`Loaded ${entry.name}.`);
    });
    el("print-collection-delete").addEventListener("click",()=>{if(select.value==="")return;const i=Number(select.value);if(!entries[i])return;commit(entries.filter((_,j)=>i!==j),-1,"Saved product removed.");});
    render();return Object.freeze({render});
  }
  const api=Object.freeze({create,normalize});
  if(typeof globalThis!=="undefined")globalThis.PixelBugPrintCollections=api;
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
})();
