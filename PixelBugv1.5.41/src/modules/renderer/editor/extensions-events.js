const bindExtensionsEvents = () => {
  // Extension wiring
  brushPresetSelect?.addEventListener("change", e => { activeBrushId = normalizeBrushId(e.target.value); renderBrushLab(); saveExtensionPrefs(); });
  brushDensityInput?.addEventListener("input", e => { brushLabSettings = normalizeBrushLabSettings({ ...brushLabSettings, density: e.target.value }); renderBrushLab(); saveExtensionPrefs(); });
  brushPatternScaleInput?.addEventListener("input", e => { brushLabSettings = normalizeBrushLabSettings({ ...brushLabSettings, patternScale: e.target.value }); renderBrushLab(); saveExtensionPrefs(); });
  brushSourceColorInput?.addEventListener("input", e => { brushLabSettings = normalizeBrushLabSettings({ ...brushLabSettings, sourceColor: e.target.value }); updateBrushLabControls(); saveExtensionPrefs(); });
  brushSaveBtn?.addEventListener("click", saveSelectionAsBrush);
  brushClearBtn?.addEventListener("click", () => { customBrushes = []; activeBrushId = "square"; renderBrushLab(); saveExtensionPrefs(); setStatus("Custom brushes cleared."); });
  effectPreviewBtn?.addEventListener("click", () => runSelectedEffect(false));
  effectApplyBtn?.addEventListener("click", () => runSelectedEffect(true));
  effectClearBtn?.addEventListener("click", () => { effectPreview = null; previewLayer = null; previewLayerOwner = ""; previewLayerPoints.clear(); drawCanvas(); setStatus("Effect preview cleared."); });
  assetExportBtn?.addEventListener("click", () => runExportAction(exportAssetPack, "Asset Pack Export"));
  assetImportInput?.addEventListener("change", e => importAssetPack(e.target.files?.[0]));
  scriptRunBtn?.addEventListener("click", runScriptConsole);

  // Mod events
  modModeBtn?.addEventListener("click", () => setModMode(!modMode));
  modNewBtn?.addEventListener("click", newModDraft);
  modValidateBtn?.addEventListener("click", () => validateModDraft(true));
  modInstallBtn?.addEventListener("click", () => { try { installCurrentModDraft(); } catch (error) { setStatus(`Install failed: ${error.message}`); } });
  modSyncIdBtn?.addEventListener("click", () => { if (modIdInput) modIdInput.value = cleanModId(modNameInput?.value); modIdTouched = false; scheduleModDraftSave(); validateModDraft(false); setStatus("Mod ID synced from name."); });
  modNameInput?.addEventListener("input", () => { if (!modIdTouched && modIdInput) modIdInput.value = cleanModId(modNameInput.value); scheduleModDraftSave(); });
  modIdInput?.addEventListener("input", () => { modIdTouched = true; scheduleModDraftSave(); });
  modUndoBtn?.addEventListener("click", undoModPreview);
  modRedoBtn?.addEventListener("click", redoModPreview);
  modResetBtn?.addEventListener("click", () => resetModPreview(true, true));
  modClearBtn?.addEventListener("click", clearModPreview);
  modTestBrushBtn?.addEventListener("click", () => { if (!modPreviewPixels) resetModPreview(false, false); pushModHistory(); modBrushQueue = modBrushQueue.then(() => stampModBrush(Math.floor(projectWidth() / 2), Math.floor(projectHeight() / 2))); });
  modUseCanvasInput?.addEventListener("change", () => { resetModPreview(true, true); scheduleModDraftSave(); });
  modExampleDotBtn?.addEventListener("click", () => loadModBrushExample("dot"));
  modExamplePlusBtn?.addEventListener("click", () => loadModBrushExample("plus"));
  modExampleInvertBtn?.addEventListener("click", () => loadModEffectExample("invert"));
  modExampleOutlineBtn?.addEventListener("click", () => loadModEffectExample("outline"));
  modRunEffectBtn?.addEventListener("click", () => runModEffect(true, true));
  modPlayUiApplyBtn?.addEventListener("click", () => applyModPlayUi(true));
  modPlayUiCurrentBtn?.addEventListener("click", () => { if (modPlayUiCode) modPlayUiCode.value = stringifyPlayUiMod(); scheduleModDraftSave(); setStatus("Current Play UI settings loaded into the mod editor."); });
  modExportBtn?.addEventListener("click", () => runExportAction(exportModPack, "Mod Pack Export"));
  modImportBtn?.addEventListener("click", () => modImportInput?.click());
  modImportInput?.addEventListener("change", e => importModPack(e.target.files?.[0]));
  modLiveBtn?.addEventListener("click", () => {
    modLivePreview = !modLivePreview;
    modLiveBtn.setAttribute("aria-pressed", String(modLivePreview));
    if (modLivePreview) scheduleModEffect();
    else { clearTimeout(modPreviewTimer); clearModEffectPreview(); drawModPreview(); }
    scheduleModDraftSave();
    setStatus(modLivePreview ? "Live effect preview on." : "Live effect preview off.");
  });
  modBrushSourceSelect?.addEventListener("change", () => { syncModSourceControls(); scheduleModDraftSave(); setStatus(modBrushSourceSelect.value === "installed" ? "Testing an installed brush." : "Testing custom brush code."); });
  modEffectSourceSelect?.addEventListener("change", () => { syncModSourceControls(); clearModEffectPreview(); drawModPreview(); if (modLivePreview) scheduleModEffect(); scheduleModDraftSave(); setStatus(modEffectSourceSelect.value === "installed" ? "Testing an installed effect." : "Testing custom effect code."); });
  modEffectSelect?.addEventListener("change", () => { if (modLivePreview && modEffectSourceSelect?.value === "installed") scheduleModEffect(); scheduleModDraftSave(); });
  modBrushSelect?.addEventListener("change", () => { scheduleModDraftSave(); setStatus("Installed brush selected for testing."); });
  modEffectCode?.addEventListener("input", () => { clearModEffectPreview(); drawModPreview(); scheduleModEffect(); scheduleModDraftSave(); });
  modBrushCode?.addEventListener("input", scheduleModDraftSave);
  modPlayUiCode?.addEventListener("input", scheduleModDraftSave);
  [modIncludeBrush, modIncludeEffect, modIncludePlayUi, modPermissionCanvasRead, modPermissionPixelsWrite, modPermissionPlayUi].forEach(control => control?.addEventListener("change", () => { scheduleModDraftSave(); validateModDraft(false); }));
  modPreviewCanvas?.addEventListener("pointerdown", e => { modPointerDown = true; pushModHistory(); modPreviewCanvas.setPointerCapture?.(e.pointerId); const p = getModPixel(e); modBrushQueue = modBrushQueue.then(() => stampModBrush(p.x, p.y)); });
  modPreviewCanvas?.addEventListener("pointermove", e => { if (!modPointerDown) return; const p = getModPixel(e); modBrushQueue = modBrushQueue.then(() => stampModBrush(p.x, p.y)); });
  modPreviewCanvas?.addEventListener("pointerup", e => { modPointerDown = false; modPreviewCanvas.releasePointerCapture?.(e.pointerId); });
  modPreviewCanvas?.addEventListener("pointercancel", () => { modPointerDown = false; });
  modSandboxPanel?.addEventListener("keydown", e => {
    const editingText = e.target instanceof HTMLTextAreaElement || (e.target instanceof HTMLInputElement && !["checkbox", "radio", "button"].includes(e.target.type));
    if ((e.ctrlKey || e.metaKey) && e.code === "KeyZ" && !editingText) { e.preventDefault(); e.shiftKey ? redoModPreview() : undoModPreview(); return; }
    if ((e.ctrlKey || e.metaKey) && e.code === "Enter") {
      if (e.target === modBrushCode) { e.preventDefault(); modTestBrushBtn?.click(); }
      else if (e.target === modEffectCode) { e.preventDefault(); modRunEffectBtn?.click(); }
      else if (e.target === modPlayUiCode) { e.preventDefault(); modPlayUiApplyBtn?.click(); }
    }
  });
};
