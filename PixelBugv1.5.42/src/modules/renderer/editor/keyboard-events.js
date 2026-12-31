const bindKeyboardEvents = () => {
  window.addEventListener("keydown", e => {
    const editable = ["INPUT", "TEXTAREA", "SELECT"].includes(e.target?.tagName) || e.target?.isContentEditable;
    if (editable) {
      if (e.key === "Escape") {
        if (commandPaletteOverlay && !commandPaletteOverlay.hidden) closeCommandPalette();
        else e.target.blur?.();
      }
      return;
    }
    if(playRunning&&document.activeElement===playCanvas&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&playInputPreferences.actionFor(e.code,playPreferences))return;
    if (shortcutMatches(e, shortcuts.commandPalette)) { e.preventDefault(); openCommandPalette(); return; }
    if (e.key === "Escape" && commandPaletteOverlay && !commandPaletteOverlay.hidden) { e.preventDefault(); closeCommandPalette(); return; }
    if (e.key === "Escape" && selectionDrag?.mode === "polygon") { e.preventDefault(); cancelPolygonSelection(); return; }
    if (e.key === "Escape" && selectionTransformOverlay && !selectionTransformOverlay.hidden) { e.preventDefault(); closeSelectionTransform(); return; }
    if (e.key === "Escape" && tilemapEditorOverlay && !tilemapEditorOverlay.hidden) { e.preventDefault(); closeTileMapEditor(); return; }
    if (e.key === "Escape" && recentProjectsOverlay && !recentProjectsOverlay.hidden) { e.preventDefault(); closeRecentProjectsModal(); return; }
    if (e.key === "Escape" && selectionBox && (pixelizerOverlay.hidden && voxelOverlay.hidden && customSizeOverlay.hidden && privacyOverlay.hidden && (!newProjectOverlay || newProjectOverlay.hidden) && (!exportOverlay || exportOverlay.hidden) && (!settingsOverlay || settingsOverlay.hidden))) { e.preventDefault(); selectionAction("clear"); return; }
    if (e.key === "Escape" && !pixelizerOverlay.hidden) { closePixelizerModal(); return; }
    if (e.key === "Escape" && !voxelOverlay.hidden) { closeVoxelModal(); return; }
    if (e.key === "Escape" && !customSizeOverlay.hidden) { closeCustomSizeModal(); return; }
    if (e.key === "Escape" && !privacyOverlay.hidden) { closePrivacyModal(); return; }
    if (e.key === "Escape" && newProjectOverlay && !newProjectOverlay.hidden) { closeNewProjectConfirm(); return; }
    if (e.key === "Escape" && exportOverlay && !exportOverlay.hidden) { closeExportModal(); return; }
    if (listeningShortcut) {
      const combo = normalizeShortcutEvent(e);
      if (combo) {
        e.preventDefault();
        const action = listeningShortcut;
        const validation = ShortcutPreferences.validate(action, combo, shortcuts);
        if (!validation.ok) {
          if (shortcutSettingsStatus) shortcutSettingsStatus.textContent = validation.error;
          setStatus(validation.error);
          return;
        }
        shortcuts[action] = validation.value;
        listeningShortcut = null;
        saveShortcuts();
        setupTools();
        renderShortcutSettings();
        if (shortcutSettingsStatus) shortcutSettingsStatus.textContent = `${SHORTCUT_LABELS[action] || action} set to ${validation.value}.`;
        setStatus("Shortcut updated.");
      }
      return;
    }
    if (settingsOverlay && !settingsOverlay.hidden && e.key === "Escape") { e.preventDefault(); closeSettingsModal(); return; }
    if (shortcutMatches(e, shortcuts.settings)) { e.preventDefault(); openSettingsModal(); return; }
    if (shortcutMatches(e, shortcuts.saveAs)) { e.preventDefault(); saveProjectAs(); return; }
    if (shortcutMatches(e, shortcuts.save)) { e.preventDefault(); saveProject(); return; }
    if (shortcutMatches(e, shortcuts.open)) { e.preventDefault(); openProject(); return; }
    if (shortcutMatches(e, shortcuts.undo)) { e.preventDefault(); if (terrainPaintController?.terrainShortcut(e, false)) return; if (printMode && printPreviewOverlay && !printPreviewOverlay.hidden) undoPrintLayerEdit(); else if (voxelModeScreen) undoVoxelModeEdit(); else $("#undo-btn").click(); return; }
    if (shortcutMatches(e, shortcuts.redo) || ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "z")) { e.preventDefault(); if (terrainPaintController?.terrainShortcut(e, true)) return; if (printMode && printPreviewOverlay && !printPreviewOverlay.hidden) redoPrintLayerEdit(); else if (voxelModeScreen) redoVoxelModeEdit(); else $("#redo-btn").click(); return; }
    if (voxelModeScreen) {
      if (e.key === "Escape" && voxelModeBoneDraw.active) { e.preventDefault(); finishVoxelModeBoneChain(false); return; }
      if (e.key === "Escape" && voxelModeWeightPaint.active) { e.preventDefault(); toggleVoxelModeWeightPaint(); return; }
      if (e.key === "Escape" && voxelModeBindPaint.active) { e.preventDefault(); toggleVoxelModeBindPaint(); return; }
      if (e.key === "Escape" && voxelModeBoneEdit.active) { e.preventDefault(); toggleVoxelModeBoneEdit(false); return; }
      if (voxelModeBoneEdit.active && e.key.toLowerCase() === "e") { e.preventDefault(); extrudeVoxelModeBone(); return; }
      if (voxelModeBoneEdit.active && e.key.toLowerCase() === "i") { e.preventDefault(); insertVoxelModeBoneJoint(); return; }
      if (!e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.key.toLowerCase() === "i" && document.activeElement === voxelModePreviewCanvas && voxelModePoseModeActive() && !Object.entries(shortcuts).some(([action, combo]) => action !== "toolEyedropper" && shortcutMatches(e, combo))) {
        e.preventDefault();
        if (!e.repeat) insertVoxelModePoseKey();
        return;
      }
      if (voxelModeBoneEdit.active && ["x", "Delete", "Backspace"].includes(e.key)) { e.preventDefault(); dissolveVoxelModeBone(); return; }
      if (shortcutMatches(e, shortcuts.copy)) { e.preventDefault(); copyVoxelModeSelection(); return; }
      if (shortcutMatches(e, shortcuts.cut)) { e.preventDefault(); copyVoxelModeSelection(); deleteVoxelModeSelection(); return; }
      if (shortcutMatches(e, shortcuts.paste)) { e.preventDefault(); pasteVoxelModeSelection(); return; }
      if (shortcutMatches(e, shortcuts.deleteSelection) || e.key === "Backspace") { e.preventDefault(); deleteVoxelModeSelection(); return; }
    }
    if (!modMode && !playModeScreen && !voxelModeScreen && !printMode && !playRunning && commandPaletteOverlay?.hidden !== false && selectionTransformOverlay?.hidden !== false && tilemapEditorOverlay?.hidden !== false && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "a") { e.preventDefault(); selectAllPixels(); return; }
    if (shortcutMatches(e, shortcuts.copy)) { e.preventDefault(); selectionAction("copy"); return; }
    if (shortcutMatches(e, shortcuts.cut)) { e.preventDefault(); selectionAction("cut"); return; }
    if (shortcutMatches(e, shortcuts.paste)) { e.preventDefault(); selectionAction("paste"); return; }
    if (shortcutMatches(e, shortcuts.deleteSelection) || e.key === "Backspace") { if (selectionBox) { e.preventDefault(); selectionAction("delete"); return; } }
    if (voxelModeScreen) {
      if (["[", "PageDown"].includes(e.key)) { e.preventDefault(); moveVoxelModeSlice(-1); return; }
      if (["]", "PageUp"].includes(e.key)) { e.preventDefault(); moveVoxelModeSlice(1); return; }
      if (e.key === "Home" && document.activeElement === voxelModePreviewCanvas) { e.preventDefault(); resetVoxelModeCamera(); return; }
      if ((e.key === "+" || e.key === "=") && document.activeElement === voxelModePreviewCanvas) { e.preventDefault(); zoomVoxelModeCamera(1.12); return; }
      if (e.key === "-" && document.activeElement === voxelModePreviewCanvas) { e.preventDefault(); zoomVoxelModeCamera(1 / 1.12); return; }
      if (document.activeElement === voxelModePreviewCanvas && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) {
        e.preventDefault();
        orbitVoxelModeCamera(e.key === "ArrowLeft" ? -Math.PI / 36 : e.key === "ArrowRight" ? Math.PI / 36 : 0, e.key === "ArrowUp" ? -Math.PI / 36 : e.key === "ArrowDown" ? Math.PI / 36 : 0);
        return;
      }
      const voxelShortcutTools = { toolPencil: "paint", toolEraser: "erase", toolEyedropper: "pick", toolFill: "fill", toolSelect: "select", toolLine: "line", toolRect: "box", toolEllipse: "sphere" };
      if (Object.entries(voxelShortcutTools).some(([action, toolId]) => {
        if (shortcutMatches(e, shortcuts[action])) { e.preventDefault(); if (voxelModeBoneEdit.active) toggleVoxelModeBoneEdit(false); if (voxelModeWeightPaint.active) toggleVoxelModeWeightPaint(); if (voxelModeBindPaint.active) toggleVoxelModeBindPaint(); voxelModel().tool = toolId; updateVoxelModeToolButtons(); saveLocal(); setStatus(`Voxel ${toolId} tool selected.`); return true; }
        return false;
      })) return;
    }
    Object.entries(TOOL_SHORTCUT_ACTIONS).some(([action, toolId]) => {
      if (shortcutMatches(e, shortcuts[action])) { e.preventDefault(); setTool(toolId); return true; }
      return false;
    });
  });

  window.addEventListener("keydown", e => {
    if (!playRunning) {
      if (state.playMode.worldType === "voxel3d") return;
      if (playModeScreen && document.activeElement === playCanvas && selectedPlayProp >= 0 && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.code)) {
        e.preventDefault();
        const snap = playObjectSnap();
        nudgeSelectedPlayProp(e.code === "ArrowLeft" ? -snap : e.code === "ArrowRight" ? snap : 0, e.code === "ArrowUp" ? -snap : e.code === "ArrowDown" ? snap : 0);
      }
      return;
    }
    if(e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||e.target?.closest?.("button,input,select,textarea,summary,a,[contenteditable=true]"))return;
    const action=playInputPreferences.actionFor(e.code,playPreferences);
    if(!action)return;
    e.preventDefault();
    if(action==="reset"){if(!e.repeat)resetPlayActor();return;}
    if(playGameFinished||playPaused)return;
    if(action==="interact"){if(!e.repeat)playDialogueActive?advanceDialogueRuntime():runCharacterInteraction();return;}
    playKeys[e.code]=true;
  });
  window.addEventListener("keyup", e => { playKeys[e.code] = false; });
  playCanvas?.addEventListener("blur",()=>{playKeys={};});
};
