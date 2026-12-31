const bindEditorEvents = () => {
  // Event wiring
  voxelModeWebGLCanvas?.addEventListener("webglcontextlost", event => { event.preventDefault(); voxelModeGlState = null; if (!voxelOverlay.hidden) drawVoxelModePreview(); });
  voxelModeWebGLCanvas?.addEventListener("webglcontextrestored", () => { voxelModeGlState = null; if (!voxelOverlay.hidden) drawVoxelModePreview(); });
  canvas.addEventListener("pointerdown", beginDraw); canvas.addEventListener("pointermove", moveDraw); canvas.addEventListener("pointerup", endDraw); canvas.addEventListener("pointercancel", endDraw); canvas.addEventListener("pointerleave", endDraw);
  canvas.addEventListener("dblclick", event => { if (tool === "select" && selectionDrag?.mode === "polygon") { event.preventDefault(); finishPolygonSelection(); } });
  canvas.addEventListener("keydown", handleCanvasKeydown);
  canvas.addEventListener("focus", () => {
    keyboardCursorVisible = true;
    drawCanvas();
    announceKeyboardCursor("Keyboard canvas active.");
  });
  canvas.addEventListener("blur", () => {
    keyboardCursorVisible = false;
    drawCanvas();
  });
  colorPicker.oninput = e => { color = e.target.value; syncColorInputs(color); renderPalette(); saveEditorPreferences(); };
  paletteColorWheel.oninput = e => { color = e.target.value; syncColorInputs(color); renderPalette(); saveEditorPreferences(); };
  paletteHexInput.oninput = e => { const next = e.target.value.trim(); if (isHexColor(next)) { color = next; syncColorInputs(color); renderPalette(); saveEditorPreferences(); } };
  brushSizeInput.oninput = e => { brushSize = Number(e.target.value); brushSizeOutput.textContent = `${brushSize} px`; };
  canvasSizeSelect.onchange = e => { const value = String(e.target.value || ""); if (!value) return; const [w, h] = value.includes("x") ? value.split("x").map(Number) : [Number(value), Number(value)]; resizeProject(w, h); };
  frameDurationInput.onchange = e => { pushHistory(); frame().duration = Number(e.target.value) || 120; renderFrames(); saveLocal(); };
  layerOpacityInput.oninput = e => { if (!layerOpacityHistoryActive) { pushHistory(); layerOpacityHistoryActive = true; } layer().opacity = Number(e.target.value)/100; invalidateArtworkCaches(); drawCanvas(); renderLayers(); };
  layerOpacityInput.onchange = () => { if (!layerOpacityHistoryActive) return; finalizePendingHistory(); layerOpacityHistoryActive = false; saveLocal(); };
  layerBlendModeSelect && (layerBlendModeSelect.onchange = e => { pushHistory(); layer().blendMode = normalizeBlendMode(e.target.value); invalidateArtworkCaches(); drawCanvas(); renderLayers(); saveLocal(); });
  $("#toggle-grid-btn").onclick = e => { showGrid=!showGrid; e.target.textContent=showGrid?"Grid On":"Grid Off"; e.target.setAttribute("aria-pressed", String(showGrid)); drawCanvas(); saveEditorPreferences(); };
  $("#toggle-onion-btn").onclick = e => { showOnion=!showOnion; e.target.textContent=showOnion?"Onion On":"Onion Off"; e.target.setAttribute("aria-pressed", String(showOnion)); drawCanvas(); saveEditorPreferences(); };
  $("#undo-btn").onclick = () => {
    if (voxelModeScreen) { undoVoxelModeEdit(); return; }
    finalizePendingHistory();
    if (!undoStack.length) return;
    const entry = undoStack.pop();
    redoStack.push(entry);
    applyBaseHistory(entry, "undo");
  };
  $("#redo-btn").onclick = () => {
    if (voxelModeScreen) { redoVoxelModeEdit(); return; }
    finalizePendingHistory();
    if (!redoStack.length) return;
    const entry = redoStack.pop();
    undoStack.push(entry);
    applyBaseHistory(entry, "redo");
  };






  fileActionsBtn?.addEventListener("click", event => {
    event.stopPropagation();
    setFileActionsOpen(Boolean(fileActionsMenu?.hidden));
  });
  fileActionsMenu?.addEventListener("click", event => {
    if (event.target?.closest?.("button")) closeFileActionsMenu();
  });
  document.addEventListener("click", event => {
    if (!fileActionsMenu || fileActionsMenu.hidden) return;
    if (event.target === fileActionsBtn || fileActionsMenu.contains(event.target)) return;
    closeFileActionsMenu();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") closeFileActionsMenu();
  });
  $("#new-project-btn").onclick = openNewProjectConfirm; $("#save-project-btn").onclick = saveProject; saveProjectAsBtn.onclick = saveProjectAs; $("#open-project-btn").onclick = openProject;
  exportMenuBtn && (exportMenuBtn.onclick = openExportModal);
  closeExportBtn && (closeExportBtn.onclick = closeExportModal);
  exportOverlay && exportOverlay.addEventListener("click", e => { if (e.target === exportOverlay) closeExportModal(); });
  $("#export-png-btn").onclick = () => runExportAction(exportPNG, "PNG Export"); $("#export-sheet-btn").onclick = () => runExportAction(exportSheet, "Sprite Sheet Export"); $("#export-gif-btn").onclick = () => runExportAction(exportGIF, "Animated GIF Export");
  confirmNewProjectBtn && (confirmNewProjectBtn.onclick = confirmNewProject);
  cancelNewProjectBtn && (cancelNewProjectBtn.onclick = closeNewProjectConfirm);
  keepCurrentProjectBtn && (keepCurrentProjectBtn.onclick = closeNewProjectConfirm);
  newProjectOverlay && newProjectOverlay.addEventListener("click", e => { if (e.target === newProjectOverlay) closeNewProjectConfirm(); });
  $("#add-frame-btn").onclick = () => addFrame(false); $("#duplicate-frame-btn").onclick = () => addFrame(true); $("#delete-frame-btn").onclick = deleteFrame;
  $("#add-layer-btn").onclick = () => addLayer(false); $("#duplicate-layer-btn").onclick = () => addLayer(true); $("#delete-layer-btn").onclick = deleteLayer; $("#layer-up-btn").onclick = () => moveLayer(1); $("#layer-down-btn").onclick = () => moveLayer(-1); addLayerGroupBtn && (addLayerGroupBtn.onclick = addLayerGroup); moveLayerGroupBtn && (moveLayerGroupBtn.onclick = moveLayerToGroup);
  openPixelizerBtn.setAttribute("aria-haspopup", "dialog");
  openPixelizerBtn.setAttribute("aria-expanded", "false");
  openPixelizerBtn.onclick = openPixelizerModal;
  closePixelizerBtn.onclick = closePixelizerModal;
  pixelizerOverlay.addEventListener("click", e => { if (e.target === pixelizerOverlay) closePixelizerModal(); });
};
