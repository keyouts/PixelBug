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
  function mountPreferences(document,initial,change,voxelOnly=false){
    if(!document.querySelector||!document.createElement)return;
    const host=document.querySelector("main");if(!host)return;
    const section=document.createElement("section");section.className="game-access-settings";
    const heading=document.createElement("button");heading.type="button";heading.textContent="Accessibility and controls";heading.setAttribute("aria-expanded","false");heading.setAttribute("aria-controls","game-access-settings-fields");
    const panel=document.createElement("div");panel.id="game-access-settings-fields";panel.hidden=true;
    heading.addEventListener("click",()=>{panel.hidden=!panel.hidden;heading.setAttribute("aria-expanded",String(!panel.hidden));});
    section.append(heading,panel);
    let value=preferences(initial);
    const status=document.createElement("p");status.setAttribute("role","status");status.className="sr-only";
    const field=(name,options,current,onChange)=>{
      const label=document.createElement("label"),select=document.createElement("select");label.textContent=name+" ";select.setAttribute("aria-label",name);
      for(const [key,text] of options){const option=document.createElement("option");option.value=key;option.textContent=text;select.append(option);}
      select.value=current;select.addEventListener("change",()=>onChange(select));label.append(select);panel.append(label,document.createElement("br"));return select;
    };
    function commit(next){value=preferences(next);change(value);status.textContent="Game preferences updated.";}
    for(const name of Object.keys(defaults)){
      const choices=allowed.filter(key=>!Object.entries(defaults).some(([other,codes])=>other!==name&&codes.includes(key)));
      field(name[0].toUpperCase()+name.slice(1),[["","Default ("+defaults[name].map(key=>key.replace(/^Key|^Digit/,"")).join(" / ")+")"],...choices.map(key=>[key,key.replace(/^Key|^Digit/,"")])],value.bindings[name]||"",select=>{
        if(select.value&&Object.entries(value.bindings).some(([other,key])=>other!==name&&key===select.value)){select.value=value.bindings[name]||"";status.textContent="That key is already assigned.";return;}
        commit({...value,bindings:{...value.bindings,[name]:select.value}});
      });
    }
    if(!voxelOnly)field("2D dialogue speed",[["0","Instant"],["12","Fast"],["22","Normal"],["45","Slow"]],String(value.dialogueSpeed),select=>commit({...value,dialogueSpeed:Number(select.value)}));
    field("Motion",[["false","Standard"],["true","Reduced"]],String(value.reduceMotion),select=>commit({...value,reduceMotion:select.value==="true"}));
    panel.append(status);host.append(section);
  }
  return { readGamepad, directions, preferences, actionFor, held, mountPreferences };
});
