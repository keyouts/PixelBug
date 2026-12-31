const {
  renderFrames, reorderFrame, renderLayers, addLayerGroup, moveLayerToGroup, escapeHtml, renderPalette,
  syncControls
} = (() => {
  // Module state
  let layerDragIndex = -1;

  // Side panels
  function normalizeSelectedAnimationFrames() {
    selectedAnimationFrames = new Set(WorkflowFeatures.normalizeFrameIndexes([...selectedAnimationFrames], state.frames.length));
    if (!selectedAnimationFrames.size) selectedAnimationFrames.add(Math.max(0, Math.min(state.activeFrame, state.frames.length - 1)));
    if (!selectedAnimationFrames.has(state.activeFrame)) state.activeFrame = [...selectedAnimationFrames][0];
    frameSelectionAnchor = Math.max(0, Math.min(Number(frameSelectionAnchor) || state.activeFrame, state.frames.length - 1));
  }
  function updateFrameSelectionOutput() {
    const output = $("#frame-selection-output");
    if (!output) return;
    const count = selectedAnimationFrames.size;
    output.textContent = count === 1 ? `Frame ${[...selectedAnimationFrames][0] + 1} selected` : `${count} frames selected`;
  }
  function selectAnimationFrame(index, event = {}) {
    const target = Math.max(0, Math.min(Number(index) || 0, state.frames.length - 1));
    if (event.shiftKey) {
      selectedAnimationFrames = new Set(WorkflowFeatures.contiguousRange([], frameSelectionAnchor, target, state.frames.length));
    } else if (event.ctrlKey || event.metaKey) {
      if (selectedAnimationFrames.has(target) && selectedAnimationFrames.size > 1) selectedAnimationFrames.delete(target);
      else selectedAnimationFrames.add(target);
      frameSelectionAnchor = target;
    } else {
      selectedAnimationFrames = new Set([target]);
      frameSelectionAnchor = target;
    }
    state.activeFrame = selectedAnimationFrames.has(target) ? target : [...selectedAnimationFrames][0];
    clampActive();
    syncControls();
    renderAll({ persist: false });
  }
  function renderFrames() {
    invalidateArtworkCaches();
    normalizeSelectedAnimationFrames();
    const list = $("#frames-list");
    const restoreFocus = list.contains(document.activeElement);
    list.replaceChildren();
    state.frames.forEach((f, i) => {
      const selected = selectedAnimationFrames.has(i);
      const row = document.createElement("div");
      row.className = "frame-row" + (i === state.activeFrame ? " active" : "") + (selected ? " selected" : "");
      row.draggable = true;
      row.dataset.frameIndex = String(i);
      row.setAttribute("role", "option");
      row.setAttribute("aria-selected", String(selected));
      row.tabIndex = i === state.activeFrame ? 0 : -1;
      const linkedCount = f.layers.filter(item => Number(item.linkedFrame) >= 0).length;
      row.innerHTML = `<span class="frame-chip" aria-hidden="true">${i + 1}</span><span>Frame ${i + 1}</span>${f.tag ? `<span class="frame-tag">${escapeHtml(f.tag)}</span>` : ""}${linkedCount ? `<span class="frame-link">${linkedCount} linked</span>` : ""}<small>${f.duration}ms</small><span class="sr-only">${selected ? "Selected" : "Not selected"}</span>`;
      row.onclick = event => selectAnimationFrame(i, event);
      row.onkeydown = event => {
        if (["Enter", " ", "ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight"].includes(event.key)) event.stopPropagation();
        if (["Enter", " "].includes(event.key)) { event.preventDefault(); selectAnimationFrame(i, event); }
        if (event.key === "ArrowUp" || event.key === "ArrowLeft") { event.preventDefault(); selectAnimationFrame(Math.max(0, i - 1), event); }
        if (event.key === "ArrowDown" || event.key === "ArrowRight") { event.preventDefault(); selectAnimationFrame(Math.min(state.frames.length - 1, i + 1), event); }
      };
      row.addEventListener("dragstart", event => {
        frameDragIndex = i;
        row.classList.add("dragging");
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", String(i));
      });
      row.addEventListener("dragend", () => { frameDragIndex = -1; row.classList.remove("dragging"); });
      row.addEventListener("dragover", event => { event.preventDefault(); row.classList.add("drag-over"); });
      row.addEventListener("dragleave", () => row.classList.remove("drag-over"));
      row.addEventListener("drop", event => {
        event.preventDefault();
        row.classList.remove("drag-over");
        const from = frameDragIndex >= 0 ? frameDragIndex : Number(event.dataTransfer.getData("text/plain"));
        reorderFrame(from, i);
      });
      list.appendChild(row);
    });
    if (restoreFocus) list.querySelector('[tabindex="0"]')?.focus({ preventScroll: true });
    updateFrameSelectionOutput();
    renderAnimationControls();
  }
  // Frame order
  function remapMovedFrameIndex(index, from, to) {
    const value = Number(index);
    if (!Number.isInteger(value) || value < 0) return index;
    if (value === from) return to;
    if (from < to && value > from && value <= to) return value - 1;
    if (from > to && value >= to && value < from) return value + 1;
    return value;
  }
  // Story export
  function remapFrameReferencesAfterMove(from, to) {
    state.frames.forEach(projectFrame => projectFrame.layers.forEach(projectLayer => {
      if (Number(projectLayer.linkedFrame) >= 0) projectLayer.linkedFrame = remapMovedFrameIndex(projectLayer.linkedFrame, from, to);
    }));
    (state.animation?.clips || []).forEach(clip => {
      const mappedStart = remapMovedFrameIndex(clip.start, from, to);
      const mappedEnd = remapMovedFrameIndex(clip.end, from, to);
      clip.start = Math.min(mappedStart, mappedEnd);
      clip.end = Math.max(mappedStart, mappedEnd);
    });
    if (!state.playMode || typeof state.playMode !== "object") return;
    ["idleFrame", "walkFrame", "jumpFrame", "backgroundFrame", "sceneryFrame"].forEach(key => {
      state.playMode[key] = remapMovedFrameIndex(state.playMode[key], from, to);
    });
    for (const key of ["runFrame", "riseFrame", "fallFrame"]) {
      if (state.playMode[key] != null) state.playMode[key] = remapMovedFrameIndex(state.playMode[key], from, to);
    }
    for (const scene of state.playMode.scenes || []) for (const key of ["runFrame", "riseFrame", "fallFrame"]) {
      if (scene[key] != null) scene[key] = remapMovedFrameIndex(scene[key], from, to);
    }
    (state.playMode.visualLayers || []).forEach(item => { item.frame = remapMovedFrameIndex(item.frame, from, to); });
    window.PixelBugPlayCustomAssetImport.remapSpriteAssets(state.playMode,index=>remapMovedFrameIndex(index,from,to));
    (state.playMode.props || []).forEach(item => { item.frame = remapMovedFrameIndex(item.frame, from, to); });
    (state.playMode.dialogue?.characters || []).forEach(item => { item.frame = remapMovedFrameIndex(item.frame, from, to); });
    (state.playMode.dialogue?.lines || []).forEach(item => { item.frame = remapMovedFrameIndex(item.frame, from, to); });
  }
  function reorderFrame(from, to) {
    if (!Number.isInteger(from) || !Number.isInteger(to) || from === to || from < 0 || to < 0 || from >= state.frames.length || to >= state.frames.length) return;
    pushHistory();
    const originalActive = state.activeFrame;
    const [moved] = state.frames.splice(from, 1);
    state.frames.splice(to, 0, moved);
    state.activeFrame = remapMovedFrameIndex(originalActive, from, to);
    selectedAnimationFrames = new Set([...selectedAnimationFrames].map(index => remapMovedFrameIndex(index, from, to)));
    frameSelectionAnchor = remapMovedFrameIndex(frameSelectionAnchor, from, to);
    remapFrameReferencesAfterMove(from, to);
    clampActive();
    renderAll();
    setStatus(`Frame ${from + 1} moved to ${to + 1}. Animation exports now use the Story order.`);
  }
  // Layer folders
  function renderLayers() {
    const list = $("#layers-list"); list.innerHTML = "";
    const f = frame();
    const groups = state.layerGroups || [];
    const layers = f.layers;

    const indexesForGroup = groupId => layers.map((item, index) => item.groupId === groupId ? index : -1).filter(index => index >= 0);
    const looseIndexes = () => layers.map((item, index) => item.groupId ? -1 : index).filter(index => index >= 0);
    const readDragIndex = event => {
      if (layerDragIndex >= 0) return layerDragIndex;
      const raw = event.dataTransfer?.getData("application/x-pixelbug-layer-index") || event.dataTransfer?.getData("text/plain");
      const index = Number(raw);
      return Number.isInteger(index) ? index : -1;
    };
    const finishLayerDrop = (event, toIndex = layers.length, groupId = null) => {
      event.preventDefault();
      event.stopPropagation();
      clearLayerDragMarkers();
      moveDraggedLayer(readDragIndex(event), toIndex, groupId);
    };
    const setDropLook = (event, item) => {
      if (layerDragIndex < 0) return false;
      event.preventDefault();
      event.stopPropagation();
      item.classList.add("drag-over");
      if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
      return true;
    };
    list.ondragover = event => {
      if (layerDragIndex < 0) return;
      event.preventDefault();
      list.classList.add("layer-drop-root");
    };
    list.ondragleave = event => { if (!list.contains(event.relatedTarget)) list.classList.remove("layer-drop-root"); };
    list.ondrop = event => {
      if (layerDragIndex < 0 || event.target.closest(".layer-row, .layer-group-row, .layer-drop-shelf")) return;
      finishLayerDrop(event, layers.length, null);
    };

    const renderRow = (l, i, hidden = false, groupId = null) => {
      const row = document.createElement("div");
      row.className = "layer-row" + (i === state.activeLayer ? " active" : "") + (hidden ? " layer-hidden-in-group" : "") + (groupId ? " grouped-layer" : " loose-layer");
      row.hidden = hidden;
      row.draggable = true;
      row.dataset.layerIndex = String(i);
      row.dataset.groupId = groupId || "";
      const grip = document.createElement("span");
      grip.className = "layer-grip";
      grip.textContent = "↕";
      grip.setAttribute("aria-hidden", "true");
      const eye = document.createElement("button");
      eye.className = "layer-eye";
      eye.type = "button";
      eye.setAttribute("aria-label", `Toggle visibility for ${l.name || `Layer ${i + 1}`}`);
      eye.textContent = l.visible ? "●" : "○";
      const input = document.createElement("input");
      input.setAttribute("aria-label", "Layer name");
      input.value = l.name || `Layer ${i + 1}`;
      const pct = document.createElement("small");
      pct.textContent = `${Math.round((l.opacity ?? 1) * 100)}%`;
      row.append(grip, eye, input);
      if (l.alphaLock) { const badge = document.createElement("span"); badge.className = "layer-badge"; badge.textContent = "Lock"; row.appendChild(badge); }
      if (l.clipping) { const badge = document.createElement("span"); badge.className = "layer-badge"; badge.textContent = "Clip"; row.appendChild(badge); }
      if (Number(l.linkedFrame) >= 0) { const badge = document.createElement("span"); badge.className = "layer-badge"; badge.textContent = `F${Number(l.linkedFrame) + 1}`; row.appendChild(badge); }
      row.appendChild(pct);
      row.onclick = e => { if (!e.target.classList.contains("layer-eye") && e.target.tagName !== "INPUT") { state.activeLayer = i; syncControls(); renderAll({ persist: false }); } };
      eye.onclick = e => { e.stopPropagation(); pushHistory(); l.visible = !l.visible; renderAll(); };
      input.onchange = e => { pushHistory(); l.name = e.target.value || `Layer ${i+1}`; renderAll(); };
      row.addEventListener("dragstart", event => {
        layerDragIndex = i;
        row.classList.add("dragging");
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("application/x-pixelbug-layer-index", String(i));
        event.dataTransfer.setData("text/plain", String(i));
        setStatus("Drag the layer onto a folder or another layer.");
      });
      row.addEventListener("dragend", () => {
        layerDragIndex = -1;
        row.classList.remove("dragging");
        clearLayerDragMarkers();
      });
      row.addEventListener("dragover", event => setDropLook(event, row));
      row.addEventListener("dragleave", () => row.classList.remove("drag-over"));
      row.addEventListener("drop", event => {
        const rect = row.getBoundingClientRect();
        const after = event.clientY > rect.top + rect.height / 2;
        finishLayerDrop(event, i + (after ? 1 : 0), groupId || null);
      });
      list.appendChild(row);
    };

    groups.forEach(group => {
      const indexes = indexesForGroup(group.id);
      const head = document.createElement("div");
      head.className = "layer-group-row" + (indexes.includes(state.activeLayer) ? " active-group" : "");
      head.dataset.groupId = group.id;
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "layer-group-toggle";
      toggle.textContent = group.collapsed ? "▸" : "▾";
      const name = document.createElement("input");
      name.value = group.name || "Folder";
      name.setAttribute("aria-label", "Folder name");
      const count = document.createElement("small");
      count.textContent = `${indexes.length} layer${indexes.length === 1 ? "" : "s"}`;
      const out = document.createElement("button");
      out.type = "button";
      out.textContent = "Empty";
      head.append(toggle, name, count, out);
      list.appendChild(head);
      toggle.onclick = () => { group.collapsed = !group.collapsed; renderLayers(); saveLocal(); };
      name.onchange = e => { pushHistory(); group.name = e.target.value || "Folder"; renderAll(); };
      out.onclick = () => { pushHistory(); indexes.forEach(i => layers[i].groupId = null); renderAll(); setStatus("Folder emptied."); };
      head.addEventListener("dragover", event => setDropLook(event, head));
      head.addEventListener("dragleave", () => head.classList.remove("drag-over"));
      head.addEventListener("drop", event => finishLayerDrop(event, layers.length, group.id));
      indexes.forEach(i => renderRow(layers[i], i, group.collapsed, group.id));
    });

    looseIndexes().forEach(i => renderRow(layers[i], i, false, null));
  }
  function clearLayerDragMarkers() {
    document.querySelectorAll(".layer-row.drag-over, .layer-group-row.drag-over").forEach(item => item.classList.remove("drag-over"));
    $("#layers-list")?.classList.remove("layer-drop-root");
  }
  function moveDraggedLayer(from, to, groupId = null) {
    const layers = frame().layers;
    if (!Number.isInteger(from) || from < 0 || from >= layers.length) return;
    const targetGroupId = groupId || null;
    const adjustedTo = Math.max(0, Math.min(Number.isInteger(to) ? to : layers.length, layers.length));
    const sameSpot = (from === adjustedTo || from + 1 === adjustedTo) && layers[from].groupId === targetGroupId;
    if (sameSpot) return;
    pushHistory();
    const [moved] = layers.splice(from, 1);
    moved.groupId = targetGroupId;
    const insertAt = Math.max(0, Math.min(from < adjustedTo ? adjustedTo - 1 : adjustedTo, layers.length));
    layers.splice(insertAt, 0, moved);
    state.activeLayer = insertAt;
    renderAll();
    setStatus(targetGroupId ? "Layer moved into folder." : "Layer moved out of folders.");
  }
  function addLayerGroup() {
    pushHistory();
    const id = `group-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    state.layerGroups.push({ id, name: `Folder ${state.layerGroups.length + 1}`, collapsed: false });
    renderAll();
    setStatus("Folder added. Drag layers into it.");
  }
  function moveLayerToGroup() {
    const layers = frame().layers;
    if (!layers.length) return;
    const activeIndex = state.activeLayer;
    if (!state.layerGroups.length) {
      pushHistory();
      const id = `group-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      state.layerGroups.push({ id, name: "Folder 1", collapsed: false });
    }
    const old = document.querySelector(".layer-move-popover");
    if (old) { old.remove(); return; }
    const panel = document.createElement("div");
    panel.className = "layer-move-popover";
    const title = document.createElement("strong");
    title.textContent = `Move ${layers[activeIndex]?.name || `Layer ${activeIndex + 1}`}`;
    const select = document.createElement("select");
    select.setAttribute("aria-label", "Choose layer folder");
    const loose = document.createElement("option");
    loose.value = "";
    loose.textContent = "No folder";
    select.appendChild(loose);
    state.layerGroups.forEach(group => {
      const option = document.createElement("option");
      option.value = group.id;
      option.textContent = group.name || "Folder";
      option.selected = layers[activeIndex]?.groupId === group.id;
      select.appendChild(option);
    });
    const actions = document.createElement("div");
    actions.className = "layer-move-actions";
    const apply = document.createElement("button");
    apply.type = "button";
    apply.textContent = "Move";
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.textContent = "Close";
    actions.append(apply, cancel);
    panel.append(title, select, actions);
    $("#layers-list")?.insertAdjacentElement("afterend", panel);
    select.focus();
    cancel.onclick = () => panel.remove();
    apply.onclick = () => {
      const targetGroupId = select.value || null;
      const targetLayer = frame().layers[activeIndex];
      if (!targetLayer) { panel.remove(); return; }
      if ((targetLayer.groupId || null) === targetGroupId) { panel.remove(); return; }
      pushHistory();
      targetLayer.groupId = targetGroupId;
      renderAll();
      setStatus(targetGroupId ? "Layer moved into folder." : "Layer moved out of folders.");
    };
  }
  function escapeHtml(s) { return s.replace(/[&<>"]/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;"}[ch])); }
  function renderPalette() {
    const preset = activePreset();
    state.palette = preset.colors;
    if (presetNameInput) presetNameInput.value = preset.name;
    palettePresetSelect.innerHTML = "";
    state.palettePresets.forEach((item, index) => {
      const option = document.createElement("option");
      option.value = String(index);
      option.textContent = item.name;
      option.selected = index === state.activePalettePreset;
      palettePresetSelect.appendChild(option);
    });
    const p = $("#palette");
    p.innerHTML = "";
    preset.colors.forEach((c, index) => {
      const wrap = document.createElement("div");
      wrap.className = "swatch-wrap";
      const b = document.createElement("button");
      b.className = "swatch" + (c.toLowerCase() === color.toLowerCase() ? " active" : "");
      b.style.background = c;
      b.setAttribute("aria-label", `Use color ${c}`);
      b.onclick = () => { color = c; syncColorInputs(c); renderPalette(); saveEditorPreferences(); };
      const remove = document.createElement("button");
      remove.className = "swatch-remove";
      remove.type = "button";
      remove.textContent = "×";
      remove.setAttribute("aria-label", `Remove ${c} from ${preset.name}`);
      remove.onclick = event => { event.stopPropagation(); removeColorFromPreset(index); };
      wrap.appendChild(b);
      wrap.appendChild(remove);
      p.appendChild(wrap);
    });
    renderVoxelModePalette();
    renderPaletteTools();
  }
  function syncControls() {
    const presetValue = `${projectWidth()}x${projectHeight()}`;
    const squareValue = String(projectWidth());
    const sizeOption = Array.from(canvasSizeSelect.options).some(option => option.value === presetValue || option.value === squareValue);
    canvasSizeSelect.value = Array.from(canvasSizeSelect.options).some(option => option.value === presetValue) ? presetValue : (sizeOption && projectWidth() === projectHeight() ? squareValue : "");
    frameDurationInput.value = frame().duration;
    const record = activeLayerRecord();
    layerOpacityInput.value = Math.round((record.opacity ?? 1) * 100);
    if (layerBlendModeSelect) layerBlendModeSelect.value = normalizeBlendMode(record.blendMode);
    if (layerAlphaLockInput) layerAlphaLockInput.checked = record.alphaLock === true;
    if (layerClippingInput) layerClippingInput.checked = record.clipping === true;
    if (canvasOperationWidthInput) canvasOperationWidthInput.value = String(projectWidth());
    if (canvasOperationHeightInput) canvasOperationHeightInput.value = String(projectHeight());
    if (canvasScalePercentSelect) canvasScalePercentSelect.value = "100";
    if (canvasScaleMultiplierInput) canvasScaleMultiplierInput.value = "1";
    if (frameTagInput) frameTagInput.value = frame().tag || "";
    syncColorInputs(color);
    syncPixelTextScale();
  }

  return {
    renderFrames, reorderFrame, renderLayers, addLayerGroup, moveLayerToGroup, escapeHtml, renderPalette,
    syncControls
  };
})();
