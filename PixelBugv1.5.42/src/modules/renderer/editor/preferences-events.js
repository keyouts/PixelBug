const bindPreferencesEvents = () => {
  customSizeBtn.setAttribute("aria-haspopup", "dialog");
  customSizeBtn.setAttribute("aria-expanded", "false");
  customSizeBtn.onclick = openCustomSizeModal;
  closeCustomSizeBtn.onclick = closeCustomSizeModal;
  applyCustomSizeBtn.onclick = applyCustomSize;
  customSizeInput.addEventListener("keydown", e => { if (e.key === "Enter") applyCustomSize(); });
  settingsBtn?.addEventListener("click", openSettingsModal);
  closeSettingsBtn?.addEventListener("click", closeSettingsModal);
  settingsOverlay?.addEventListener("click", e => { if (e.target === settingsOverlay) closeSettingsModal(); });
  resetShortcutsBtn?.addEventListener("click", () => {
    shortcuts = ShortcutPreferences.sanitize({}, DEFAULT_SHORTCUTS);
    saveShortcuts();
    setupTools();
    renderShortcutSettings();
    if (shortcutSettingsStatus) shortcutSettingsStatus.textContent = "Shortcuts reset to application defaults.";
    setStatus("Shortcuts reset.");
  });
  settingsThemeSelect?.addEventListener("change", changeInterfaceTheme);
  settingsInterfaceScale?.addEventListener("change", event => applyInterfaceScale(event.target.value, true));
  settingsCanvasCrosshair?.addEventListener("change", updateCanvasGuideSettings);
  settingsCanvasHighContrast?.addEventListener("change", updateCanvasGuideSettings);
  settingsStabilize?.addEventListener("change", event => setStabilizeEnabled(event.target.checked));
  [
    settingsReducedMotion,
    settingsStrongFocus,
    settingsLargeTargets,
    settingsFontPreset,
    settingsBoldText,
    settingsTextSize,
    settingsTextWeight,
    settingsLineSpacing,
    settingsLetterSpacing,
    settingsReduceItalics,
    settingsHighContrast,
    settingsReduceTransparency,
    settingsReduceShadows,
    settingsClearerSelection,
    settingsAnnounceActions
  ].forEach(input => input?.addEventListener("change", updateAccessibilitySettings));
  createRecoverySnapshotBtn?.addEventListener("click", createRecoverySnapshot);
  refreshRecoverySnapshotsBtn?.addEventListener("click", renderRecoverySnapshots);
  refreshProjectHealthBtn?.addEventListener("click", renderProjectHealth);
  Object.values(INTERFACE_COLOR_FIELDS).forEach(input => {
    input?.addEventListener("input", saveInterfaceColors);
    input?.addEventListener("change", () => {
      clearTimeout(interfaceColorSaveTimer);
      prepareCustomInterfaceEditing();
      const colors = flushInterfaceColorApply();
      localStorage.setItem(STORAGE_INTERFACE_COLORS_KEY, JSON.stringify(colors));
      document.documentElement.classList.remove("theme-editing");
    });
  });
  resetInterfaceColorsBtn?.addEventListener("click", resetInterfaceColors);
  interfaceLightBtn?.addEventListener("click", () => setOriginalInterfaceTheme("light"));
  interfaceDarkBtn?.addEventListener("click", () => setOriginalInterfaceTheme("dark"));
  saveInterfacePaletteBtn?.addEventListener("click", saveCurrentInterfacePalette);
  applyInterfacePaletteBtn?.addEventListener("click", applySavedInterfacePalette);
  deleteInterfacePaletteBtn?.addEventListener("click", deleteSavedInterfacePalette);
  customInterfacePaletteSelect?.addEventListener("change", () => {
    const palettes = loadInterfacePalettes();
    const selected = Number(customInterfacePaletteSelect.value);
    if (Number.isInteger(selected) && palettes[selected] && customInterfacePaletteName) customInterfacePaletteName.value = palettes[selected].name;
  });
  customSizeOverlay.addEventListener("click", e => { if (e.target === customSizeOverlay) closeCustomSizeModal(); });
  $("#add-palette-btn").onclick = addColorToPreset;
  palettePresetSelect.onchange = e => switchPreset(e.target.value);
  $("#new-preset-btn").onclick = createPreset;
  $("#rename-preset-btn").onclick = renamePreset;
  $("#delete-preset-btn").onclick = deletePreset;
  rearrangeBtn.onclick = () => dockLayout.toggle();
};
