const {
  addColorToPreset, removeColorFromPreset, createPreset, renamePreset, deletePreset, switchPreset
} = (() => {
  // Palette presets
  function addColorToPreset() {
    const next = (paletteHexInput.value || paletteColorWheel.value || color).trim().toLowerCase();
    if (!isHexColor(next)) return setStatus("Use a valid #RRGGBB color.");
    const preset = activePreset();
    color = next;
    syncColorInputs(color);
    saveEditorPreferences();
    if (preset.colors.some(c => c.toLowerCase() === color)) {
      renderPalette();
      return setStatus(`${color} is already in ${preset.name}.`);
    }
    pushHistory();
    preset.colors.push(color);
    state.palette = preset.colors;
    renderPalette();
    saveLocal();
    setStatus(`Added ${color} to ${preset.name}.`);
  }
  function removeColorFromPreset(index) {
    const preset = activePreset();
    if (preset.colors.length <= 1) return setStatus("Preset needs at least one color.");
    const removed = preset.colors.splice(index, 1)[0];
    state.palette = preset.colors;
    renderPalette();
    saveLocal();
    setStatus(`Removed ${removed}.`);
  }
  function uniquePresetName(baseName) {
    const base = (baseName || "Preset").trim() || "Preset";
    const names = new Set(state.palettePresets.map(p => p.name.toLowerCase()));
    if (!names.has(base.toLowerCase())) return base;
    let i = 2;
    while (names.has(`${base} ${i}`.toLowerCase())) i++;
    return `${base} ${i}`;
  }
  function createPreset() {
    const typedName = presetNameInput ? presetNameInput.value.trim() : "";
    const defaultName = `Preset ${state.palettePresets.length + 1}`;
    const name = uniquePresetName(typedName && typedName !== activePreset().name ? typedName : defaultName);
    pushHistory();
    state.palettePresets.push({ name, colors: [color] });
    state.activePalettePreset = state.palettePresets.length - 1;
    state.palette = activePreset().colors;
    renderPalette();
    saveLocal();
    setStatus(`Created ${name}.`);
  }
  function renamePreset() {
    const preset = activePreset();
    const typedName = presetNameInput ? presetNameInput.value.trim() : "";
    if (!typedName) return setStatus("Type a preset name first.");
    if (typedName === preset.name) return setStatus("Type a new name first.");
    pushHistory();
    preset.name = uniquePresetName(typedName);
    renderPalette();
    saveLocal();
    setStatus(`Renamed preset to ${preset.name}.`);
  }
  function deletePreset() {
    if (state.palettePresets.length <= 1) return setStatus("At least one preset is required.");
    const preset = activePreset();
    if (!confirm(`Delete ${preset.name}?`)) return;
    pushHistory();
    state.palettePresets.splice(state.activePalettePreset, 1);
    state.activePalettePreset = Math.max(0, state.activePalettePreset - 1);
    state.palette = activePreset().colors;
    renderPalette();
    saveLocal();
    setStatus("Preset deleted.");
  }
  function switchPreset(index) {
    state.activePalettePreset = Number(index);
    state.palette = activePreset().colors;
    if (state.palette.length) color = state.palette[0];
    syncColorInputs(color);
    saveEditorPreferences();
    renderPalette();
    saveLocal();
    setStatus(`Using ${activePreset().name}.`);
  }

  return {
    addColorToPreset, removeColorFromPreset, createPreset, renamePreset, deletePreset, switchPreset
  };
})();
