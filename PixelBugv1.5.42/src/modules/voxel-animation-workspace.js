(() => {
  const $ = selector => document.querySelector(selector);
  const timeline = $("#voxel-mode-timeline");
  const dopesheet = $("#voxel-animation-dopesheet");
  if (!timeline || !dopesheet) return;

  let renderFrame = 0;
  let stateFrame = 0;
  const pixelsPerMillisecond = .8;
  const status = $("#voxel-retime-status");
  let drag = null;
  let suppressClick = null;

  // Timing handles
  function setWidth(button,duration) {
    button.style.setProperty("--voxel-key-width",`${duration*pixelsPerMillisecond}px`);
    button.querySelector(".voxel-dopesheet-time").textContent=duration;
  }
  function report(message) { if(status)status.textContent=message; }
  function cancelDrag() {
    if(!drag)return;
    const {button,previous,previousTime,currentTime}=drag;
    setWidth(previous,previousTime);setWidth(button,currentTime);
    button.classList.remove("is-retiming");
    drag=null;
  }
  function retimeKey(button,delta) {
    const previous=button.previousElementSibling;
    if(!previous || !button.dataset.frameIndex || Number(button.dataset.frameIndex)<1)return false;
    const before=Number(previous.dataset.duration), current=Number(button.dataset.duration);
    const result=window.PixelBugVoxelFeatures.retimeDurationPair(before,current,delta);
    if(!result?.shift)return false;
    if(typeof retimeVoxelModeKey!=="function" || !retimeVoxelModeKey(Number(button.dataset.frameIndex),result.shift,before,current))return false;
    report(`Key ${Number(button.dataset.frameIndex)+1} moved ${Math.abs(result.shift)} milliseconds ${result.shift>0?"later":"earlier"}.`);
    return true;
  }
  function bindTiming(button) {
    if(Number(button.dataset.frameIndex)===0)return;
    button.addEventListener("pointerdown",event=>{
      if(event.button!==0 || event.pointerType==="touch" || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || drag || (typeof voxelModeAnimationPlaying!=="undefined" && voxelModeAnimationPlaying))return;
      const previous=button.previousElementSibling;
      if(!previous)return;
      drag={button,previous,pointerId:event.pointerId,x:event.clientX,previousTime:Number(previous.dataset.duration),currentTime:Number(button.dataset.duration),shift:0,moved:false};
      button.setPointerCapture?.(event.pointerId);
    });
    button.addEventListener("pointermove",event=>{
      if(!drag || drag.button!==button || event.pointerId!==drag.pointerId)return;
      const distance=event.clientX-drag.x;
      if(!drag.moved && Math.abs(distance)<4)return;
      drag.moved=true;
      event.preventDefault();
      const result=window.PixelBugVoxelFeatures.retimeDurationPair(drag.previousTime,drag.currentTime,Math.round(distance/pixelsPerMillisecond/10)*10);
      if(!result)return;
      drag.shift=result.shift;
      setWidth(drag.previous,result.before);setWidth(button,result.current);
      button.classList.add("is-retiming");
    });
    button.addEventListener("pointerup",event=>{
      if(!drag || drag.button!==button || event.pointerId!==drag.pointerId)return;
      const {moved,shift}=drag;
      cancelDrag();
      if(moved){
        suppressClick=button;
        setTimeout(()=>{if(suppressClick===button)suppressClick=null;},0);
        if(!retimeKey(button,shift))report("Key timing unchanged.");
      }
    });
    for(const type of ["pointercancel","lostpointercapture"])button.addEventListener(type,()=>{if(drag?.button===button)cancelDrag();});
    button.addEventListener("keydown",event=>{
      if(event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && ["ArrowLeft","ArrowRight"].includes(event.key)){
        event.preventDefault();event.stopPropagation();
        if(!retimeKey(button,event.key==="ArrowLeft"?-10:10))report("Key timing unchanged.");
      }
    });
  }

  function scheduleRender() {
    if (renderFrame) cancelAnimationFrame(renderFrame);
    renderFrame = requestAnimationFrame(() => {
      renderFrame = 0;
      renderDopeSheet();
    });
  }

  function scheduleStateSync() {
    if (stateFrame) cancelAnimationFrame(stateFrame);
    stateFrame = requestAnimationFrame(() => {
      stateFrame = 0;
      syncDopeSheetStates();
    });
  }

  function frameFacts(button) {
    const label = button.getAttribute("aria-label") || "";
    const cubeMatch = label.match(/,\s*(\d+) cubes?/i);
    const timeMatch = label.match(/Frame\s+(\d+),\s*(\d+) milliseconds/i);
    return {
      index: Math.max(0, Number(button.dataset.frameIndex) || 0),
      cubes: Math.max(0, Number(cubeMatch?.[1]) || 0),
      duration: Math.max(0, Number(timeMatch?.[2]) || 0),
      posed: /posed bone|rest pose key/i.test(label),
      selected: button.getAttribute("aria-selected") === "true",
      preview: button.classList.contains("is-preview")
    };
  }

  function renderDopeSheet() {
    const frames = [...timeline.querySelectorAll(".voxel-animation-frame")];
    cancelDrag();
    const scroll = dopesheet.scrollLeft, focused = dopesheet.contains(document.activeElement) ? document.activeElement?.dataset.frameIndex : null;
    dopesheet.replaceChildren();
    if (!frames.length) {
      const empty = document.createElement("div");
      empty.className = "voxel-dopesheet-empty";
      empty.textContent = "No keyframes yet.";
      dopesheet.appendChild(empty);
      return;
    }
    let elapsed=0;
    frames.forEach(source => {
      const facts = frameFacts(source);
      const button = document.createElement("button");
      button.type = "button";
      button.className = `voxel-dopesheet-frame${facts.selected ? " is-selected" : ""}${facts.preview ? " is-preview" : ""}`;
      button.dataset.frameIndex = String(facts.index);
      button.dataset.duration = String(facts.duration);
      button.setAttribute("aria-pressed", String(facts.selected));
      if (facts.index) button.setAttribute("aria-keyshortcuts", "Alt+ArrowLeft Alt+ArrowRight");
      button.setAttribute("aria-label", `Frame ${facts.index + 1}. Starts at ${elapsed} milliseconds. ${facts.cubes ? "Voxel geometry key." : "No voxel geometry."} ${facts.posed ? "Pose key." : "Rest pose."} ${facts.duration} milliseconds.`);
      button.innerHTML = `<span class="voxel-dopesheet-number">${facts.index + 1}</span><span class="voxel-dopesheet-key ${facts.cubes ? "has-key" : ""}" aria-hidden="true"></span><span class="voxel-dopesheet-key pose ${facts.posed ? "has-key" : ""}" aria-hidden="true"></span><span class="voxel-dopesheet-time">${facts.duration}</span>`;
      button.title = `Key ${facts.index+1} · ${elapsed} ms${facts.index ? " · Drag to retime" : " · Fixed start"}`;
      setWidth(button,facts.duration);
      elapsed+=facts.duration;
      button.addEventListener("click", event => {
        if(suppressClick===button){event.preventDefault();suppressClick=null;return;}
        source.click();
      });
      dopesheet.appendChild(button);
      bindTiming(button);
    });
    dopesheet.scrollLeft=scroll;
    if(focused!=null)dopesheet.querySelector(`[data-frame-index="${focused}"]`)?.focus({preventScroll:true});
  }

  function syncDopeSheetStates() {
    const sources = [...timeline.querySelectorAll(".voxel-animation-frame")];
    sources.forEach(source => {
      const target = dopesheet.querySelector(`[data-frame-index="${source.dataset.frameIndex}"]`);
      if (!target) return;
      target.classList.toggle("is-selected", source.getAttribute("aria-selected") === "true");
      target.setAttribute("aria-pressed", String(source.getAttribute("aria-selected") === "true"));
      target.classList.toggle("is-preview", source.classList.contains("is-preview"));
    });
  }

  const timelineObserver = new MutationObserver(records => {
    if (records.some(record => record.type === "childList" || record.attributeName === "aria-label")) scheduleRender();
    else scheduleStateSync();
  });
  timelineObserver.observe(timeline, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-selected", "aria-label", "class"] });
  document.addEventListener("pixelbug:voxel-workspace-opened", event => { if (event.detail?.name === "animation") scheduleRender(); });
  renderDopeSheet();
})();
