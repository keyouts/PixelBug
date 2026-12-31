"use strict";

(function attachPlayInputController(root, factory) {
  const api = Object.freeze({ ...factory(), standaloneSource: `(${factory.toString()})()` });
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.PixelBugPlayInputController = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createPlayInputController() {
  function readGamepad(pads) {
    const pad = Array.from(pads || []).find(Boolean);
    if (!pad) return { left: false, right: false, up: false, down: false, jump: false, interact: false };
    const x = Number(pad.axes?.[0]) || 0;
    const y = Number(pad.axes?.[1]) || 0;
    return {
      left: x < -0.35 || pad.buttons?.[14]?.pressed === true,
      right: x > 0.35 || pad.buttons?.[15]?.pressed === true,
      up: y < -0.35 || pad.buttons?.[12]?.pressed === true,
      down: y > 0.35 || pad.buttons?.[13]?.pressed === true,
      jump: pad.buttons?.[0]?.pressed === true,
      interact: pad.buttons?.[1]?.pressed === true || pad.buttons?.[2]?.pressed === true
    };
  }
  function directions(keys = {}, pad = {}, disabled = false, prefs = null) {
    if(prefs)return Object.fromEntries(["left","right","up","down","jump"].map(name=>[name,!disabled&&Boolean(held(keys,prefs,name)||pad[name])]));
    return {
      left: !disabled && Boolean(keys.ArrowLeft || keys.KeyA || pad.left),
      right: !disabled && Boolean(keys.ArrowRight || keys.KeyD || pad.right),
      up: !disabled && Boolean(keys.ArrowUp || keys.KeyW || pad.up),
      down: !disabled && Boolean(keys.ArrowDown || keys.KeyS || pad.down),
      jump: !disabled && Boolean(keys.Space || pad.jump)
    };
  }
  const defaults={left:["ArrowLeft","KeyA"],right:["ArrowRight","KeyD"],up:["ArrowUp","KeyW"],down:["ArrowDown","KeyS"],jump:["Space"],interact:["KeyE","Enter"],reset:["KeyR"]};
  const allowed=[...new Set([...Object.values(defaults).flat(),...Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ",letter=>"Key"+letter),...Array.from("0123456789",digit=>"Digit"+digit)])];
  function preferences(value={},motion=false){
    const bindings={};
    for(const name of Object.keys(defaults)){
      const key=value?.bindings?.[name];
      if(allowed.includes(key)&&!Object.entries(defaults).some(([other,codes])=>other!==name&&codes.includes(key))&&!Object.values(bindings).includes(key))bindings[name]=key;
    }
    return {bindings,reduceMotion:typeof value?.reduceMotion==="boolean"?value.reduceMotion:motion,dialogueSpeed:[0,12,22,45].includes(value?.dialogueSpeed)?value.dialogueSpeed:22};
  }
  function actionFor(code,prefs){return Object.keys(defaults).find(name=>(prefs.bindings[name]?[prefs.bindings[name]]:defaults[name]).includes(code))||"";}
  function held(keys,prefs,name){return (prefs.bindings[name]?[prefs.bindings[name]]:defaults[name]).some(code=>keys[code]);}
  function preferenceKey(gameId){return "pixelbug.play-preferences.v1:"+encodeURIComponent(String(gameId||"default").slice(0,2048));}
  function loadPreferences(win,gameId,motion=false){
    try{return preferences(JSON.parse(win.localStorage.getItem(preferenceKey(gameId))||"null"),motion);}catch{return preferences({},motion);}
  }
  function savePreferences(win,gameId,value){
    try{win.localStorage.setItem(preferenceKey(gameId),JSON.stringify(preferences(value)));return true;}catch{return false;}
  }
  function helpText(prefs,voxel=false){
    const key=name=>(prefs.bindings[name]?[prefs.bindings[name]]:defaults[name]).map(code=>code.replace(/^Key|^Digit/,"").replace(/^Arrow/,"Arrow ")).join(" / ");
    return (voxel?key("up")+" / "+key("left")+" / "+key("down")+" / "+key("right")+" move. ":key("left")+" / "+key("right")+" move. ")+key("jump")+(voxel?"":" / "+key("up"))+" jumps. "+key("interact")+" interacts or advances dialogue. "+key("reset")+" returns to the checkpoint.";
  }
  const preferenceStyles = `
.game-access-settings > button{width:100%;min-height:38px;padding:8px 12px;box-shadow:none;border:2px solid currentColor;border-radius:5px;background:var(--panel,#24343b);color:var(--ink,#f7f2e9);font:inherit;font-weight:700;cursor:pointer}
.game-access-settings > button:focus-visible{outline:3px solid var(--route-then,#ffd447);outline-offset:3px}
.game-controls-dialog{box-sizing:border-box;position:fixed;inset:0;margin:auto;width:min(560px,calc(100vw - 32px));max-width:none;max-height:calc(100dvh - 32px);overflow:auto;padding:24px;border:2px solid var(--ink,#f7f2e9);border-radius:8px;background:var(--panel,#24343b);color:var(--ink,#f7f2e9);box-shadow:0 12px 40px #0005;font-family:inherit;line-height:1.4}
.game-controls-dialog:not([open]){display:none}
.game-controls-dialog::backdrop{background:rgba(0,0,0,.58)}
.game-controls-dialog h2{margin:0 0 8px;border:0;font-size:1.35rem;text-transform:none;letter-spacing:normal}
.game-controls-dialog p{margin:0 0 16px;font-size:.88rem;font-weight:normal}
.game-controls-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:0 0 20px}
.game-controls-binding{display:flex;flex-direction:column;gap:6px;min-width:0;font-size:.88rem;font-weight:700}
.game-controls-dialog button,.game-controls-dialog select{box-sizing:border-box;min-width:0;min-height:42px;padding:8px 12px;font:inherit;font-weight:650;line-height:1.3;border:1px solid currentColor;border-radius:5px;box-shadow:none;background:var(--soft,#354952);color:inherit;white-space:normal;overflow-wrap:anywhere}
.game-controls-dialog button{cursor:pointer}
.game-controls-dialog button:hover{background:var(--soft-2,#445e69)}
.game-controls-dialog button:focus-visible,.game-controls-dialog select:focus-visible{outline:3px solid var(--route-then,#ffd447);outline-offset:3px}
.game-controls-dialog .game-controls-key[aria-pressed=true]{background:var(--ink,#f7f2e9);color:var(--panel,#24343b)}
.game-controls-options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;padding-top:16px;border-top:1px solid currentColor}
.game-controls-options label{display:flex;flex-direction:column;gap:6px;min-width:0;font-size:.88rem;font-weight:700}
.game-controls-options select{width:100%;appearance:auto;cursor:pointer}
.game-controls-dialog .game-controls-status{min-height:2.8em;margin:12px 0;font-size:.85rem;overflow-wrap:anywhere}
.game-controls-footer{display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px}
.game-controls-dialog .game-controls-done{background:var(--ink,#f7f2e9);color:var(--panel,#24343b);min-width:100px}
@media(max-width:460px){.game-controls-dialog{padding:16px;width:calc(100vw - 20px);max-height:calc(100dvh - 20px)}.game-controls-grid,.game-controls-options{grid-template-columns:minmax(0,1fr);gap:10px}}
`;
  function keyLabel(code){return code.replace(/^Key|^Digit/,"").replace(/^Arrow/,"")+ (code.startsWith("Arrow")?" arrow":"");}
  function mountPreferences(document,initial,change,voxelOnly=false,options={}){
    if(!document.querySelector||!document.createElement)return;
    const host=options.host||document.querySelector("main");if(!host)return;
    const id=options.id||"game-access-settings-fields";
    const section=document.createElement("section");section.className="game-access-settings";
    const heading=document.createElement("button");heading.type="button";heading.textContent="Controls";heading.setAttribute("aria-haspopup","dialog");heading.setAttribute("aria-expanded","false");heading.setAttribute("aria-controls",id);
    const panel=document.createElement("dialog");panel.id=id;panel.className="game-controls-dialog";panel.setAttribute("aria-labelledby",id+"-title");panel.setAttribute("aria-describedby",id+"-instructions");
    const title=document.createElement("h2");title.id=id+"-title";title.textContent="Controls";
    const instructions=document.createElement("p");instructions.id=id+"-instructions";instructions.textContent="Select a control, then press the key you want to use. Press Esc to cancel. Changes save automatically.";
    const grid=document.createElement("div");grid.className="game-controls-grid";
    const settings=document.createElement("div");settings.className="game-controls-options";
    const status=document.createElement("p");status.className="game-controls-status";status.setAttribute("role","status");status.setAttribute("aria-atomic","true");
    const footer=document.createElement("div");footer.className="game-controls-footer";
    panel.append(title,instructions,grid,settings,status,footer);section.append(heading,panel);host.append(section);
    let value=preferences(initial),listening="",suppressedCode="";
    const fields=new Map(),buttons=new Map();
    const nameLabel=name=>name[0].toUpperCase()+name.slice(1);
    function renderBindings(){
      for(const [name,button] of buttons){
        const text=(value.bindings[name]?[value.bindings[name]]:defaults[name]).map(keyLabel).join(" / ");
        button.textContent=listening===name?"Press a key…":text;
        button.setAttribute("aria-label",nameLabel(name)+": "+text+(listening===name?". Waiting for key":". Change key"));
        button.setAttribute("aria-pressed",String(listening===name));
      }
    }
    function cancel(message="Key assignment canceled."){if(!listening)return;listening="";renderBindings();status.textContent=message;}
    function sync(next){value=preferences(next);renderBindings();if(fields.has("2D dialogue speed"))fields.get("2D dialogue speed").value=String(value.dialogueSpeed);fields.get("Motion").value=String(value.reduceMotion);}
    function commit(next,message="Controls updated."){sync(next);const saved=change(value);status.textContent=message+(saved===false?" Changes apply for this session only; storage is unavailable.":" Saved.");}
    for(const name of Object.keys(defaults)){
      const row=document.createElement("div");row.className="game-controls-binding";
      const label=document.createElement("span");label.textContent=nameLabel(name);
      const button=document.createElement("button");button.type="button";button.className="game-controls-key";button.dataset.control=name;button.setAttribute("aria-describedby",instructions.id);
      button.addEventListener("click",()=>{if(listening===name){cancel();return;}listening=name;renderBindings();status.textContent="Press a key for "+nameLabel(name)+", or Esc to cancel.";});
      button.addEventListener("blur",()=>{if(listening===name)cancel();});
      buttons.set(name,button);row.append(label,button);grid.append(row);
    }
    const field=(name,choices,current,onChange)=>{
      const label=document.createElement("label"),select=document.createElement("select");label.textContent=name;select.setAttribute("aria-label",name);
      for(const [key,text] of choices){const option=document.createElement("option");option.value=key;option.textContent=text;select.append(option);}
      fields.set(name,select);select.value=current;select.addEventListener("change",()=>onChange(select));label.append(select);settings.append(label);
    };
    if(!voxelOnly)field("2D dialogue speed",[["0","Instant"],["12","Fast"],["22","Normal"],["45","Slow"]],String(value.dialogueSpeed),select=>commit({...value,dialogueSpeed:Number(select.value)}));
    field("Motion",[["false","Standard"],["true","Reduced"]],String(value.reduceMotion),select=>commit({...value,reduceMotion:select.value==="true"}));
    const reset=document.createElement("button");reset.type="button";reset.textContent="Restore defaults";reset.addEventListener("click",()=>{cancel();commit(preferences({},document.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches===true),"Default controls restored.");});
    const done=document.createElement("button");done.type="button";done.className="game-controls-done";done.textContent="Done";done.addEventListener("click",()=>panel.close());footer.append(reset,done);
    heading.addEventListener("click",()=>{if(panel.open)return;status.textContent="";options.onOpen?.();panel.showModal();heading.setAttribute("aria-expanded","true");buttons.get("left").focus();});
    panel.addEventListener("close",()=>{cancel();suppressedCode="";heading.setAttribute("aria-expanded","false");heading.focus();});
    panel.addEventListener("keydown",event=>{
      event.stopPropagation();
      if(suppressedCode&&event.code===suppressedCode){event.preventDefault();return;}
      if(!listening)return;
      if(event.key==="Tab"){cancel();return;}
      event.preventDefault();
      if(event.key==="Escape"){cancel();return;}
      if(event.repeat)return;
      const code=event.code;
      if(event.ctrlKey||event.metaKey||event.altKey||event.shiftKey||!allowed.includes(code)){status.textContent="Choose a letter, number, arrow, Space or Enter without modifiers.";return;}
      const conflict=Object.keys(defaults).find(other=>other!==listening&&(defaults[other].includes(code)||value.bindings[other]===code));
      if(conflict){status.textContent=keyLabel(code)+" is reserved for "+nameLabel(conflict)+". Choose another key.";return;}
      const name=listening;listening="";suppressedCode=code;
      commit({...value,bindings:{...value.bindings,[name]:code}},nameLabel(name)+" set to "+keyLabel(code)+".");
    });
    panel.addEventListener("keyup",event=>{if(event.code===suppressedCode){event.stopPropagation();event.preventDefault();suppressedCode="";}});
    sync(value);
    return {sync};
  }
  return { readGamepad, directions, preferences, actionFor, held, mountPreferences, loadPreferences, savePreferences, helpText, preferenceStyles };
});
