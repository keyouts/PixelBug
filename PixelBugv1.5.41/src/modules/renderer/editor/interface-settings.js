const {
  loadInterfacePalettes, renderInterfacePaletteSelect, syncInterfaceScaleControls, applyInterfaceScale,
  stepInterfaceScale, loadCanvasGuideSetting, saveEditorPreferences, applyInterfaceSettings,
  flushInterfaceColorApply, prepareCustomInterfaceEditing, saveInterfaceColors, changeInterfaceTheme,
  setOriginalInterfaceTheme, resetInterfaceColors, saveCurrentInterfacePalette, applySavedInterfacePalette,
  deleteSavedInterfacePalette
} = (() => {
  // Module state
  const STORAGE_INTERFACE_THEME_KEY = "pixel-bug-interface-theme";
  const STORAGE_INTERFACE_PALETTES_KEY = "pixel-bug-interface-palettes";
  const STORAGE_INTERFACE_SCALE_KEY = "pixel-bug-interface-scale";
  const UI_SCALE_STEPS = [80, 100, 125, 150, 175, 200];
  const DEFAULT_INTERFACE_COLORS = {
    paper: "#ffffff",
    panel: "#ffffff",
    soft: "#f2f2f2",
    ink: "#000000",
    activeText: "#ffffff"
  };
  const DARK_INTERFACE_COLORS = {
    paper: "#121212",
    panel: "#1d1d1d",
    soft: "#2a2a2a",
    ink: "#f4f4f4",
    activeText: "#000000"
  };
  let interfaceColorFrame = 0;
  let interfaceColorApplyTimer = 0;
  let pendingInterfaceColors = null;

  function validColor(value) { return /^#[0-9a-f]{6}$/i.test(String(value || "")); }
  function readableColor(hex) {
    if (!validColor(hex)) return "#000000";
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return (r * 299 + g * 587 + b * 114) / 1000 >= 140 ? "#000000" : "#ffffff";
  }
  function softColor(hex, amount) {
    if (!validColor(hex)) return DEFAULT_INTERFACE_COLORS.soft;
    const mix = hex === "#000000" ? 255 : 0;
    const parts = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    const next = parts.map(v => Math.round(v + (mix - v) * amount));
    return `#${next.map(v => v.toString(16).padStart(2, "0")).join("")}`;
  }
  function sanitizeInterfaceColors(colors, fallback = DEFAULT_INTERFACE_COLORS) {
    return Object.fromEntries(Object.keys(DEFAULT_INTERFACE_COLORS).map(key => [key, validColor(colors?.[key]) ? colors[key] : fallback[key]]));
  }
  function loadInterfacePalettes() {
    try {
      const palettes = JSON.parse(localStorage.getItem(STORAGE_INTERFACE_PALETTES_KEY) || "[]");
      return Array.isArray(palettes) ? palettes.map((palette, index) => ({ name: String(palette?.name || `Custom ${index + 1}`).slice(0, 32), colors: sanitizeInterfaceColors(palette?.colors) })).slice(0, 24) : [];
    } catch {
      return [];
    }
  }
  function saveInterfacePalettes(palettes) {
    localStorage.setItem(STORAGE_INTERFACE_PALETTES_KEY, JSON.stringify(palettes.slice(0, 24)));
  }
  function renderInterfacePaletteSelect() {
    if (!customInterfacePaletteSelect) return;
    const palettes = loadInterfacePalettes();
    const fragment = document.createDocumentFragment();
    if (!palettes.length) {
      const option = document.createElement("option");
      option.value = "";
      option.textContent = "No saved palettes";
      fragment.appendChild(option);
      customInterfacePaletteSelect.replaceChildren(fragment);
      customInterfacePaletteSelect.disabled = true;
      return;
    }
    palettes.forEach((palette, index) => {
      const option = document.createElement("option");
      option.value = String(index);
      option.textContent = palette.name;
      fragment.appendChild(option);
    });
    customInterfacePaletteSelect.replaceChildren(fragment);
    customInterfacePaletteSelect.disabled = false;
  }
  function currentInterfaceInputColors() {
    return sanitizeInterfaceColors(Object.fromEntries(Object.entries(INTERFACE_COLOR_FIELDS).map(([key, input]) => [key, input?.value])));
  }
  function loadCustomInterfaceColors() {
    try {
      return sanitizeInterfaceColors(JSON.parse(localStorage.getItem(STORAGE_INTERFACE_COLORS_KEY) || "{}"));
    } catch {
      return { ...DEFAULT_INTERFACE_COLORS };
    }
  }
  function loadInterfaceThemeMode() {
    const mode = localStorage.getItem(STORAGE_INTERFACE_THEME_KEY);
    return ["system", "light", "dark", "custom"].includes(mode) ? mode : "system";
  }
  function normalizeInterfaceScale(value) {
    const number = Number(value);
    return UI_SCALE_STEPS.reduce((best, step) => Math.abs(step - number) < Math.abs(best - number) ? step : best, 100);
  }
  function loadInterfaceScale() {
    return normalizeInterfaceScale(localStorage.getItem(STORAGE_INTERFACE_SCALE_KEY) || 100);
  }
  function syncInterfaceScaleControls(value = loadInterfaceScale()) {
    const scale = normalizeInterfaceScale(value);
    if (settingsInterfaceScale) settingsInterfaceScale.value = String(scale);
    if (settingsInterfaceScaleOutput) settingsInterfaceScaleOutput.textContent = `${scale}%`;
  }
  function applyInterfaceScale(value = loadInterfaceScale(), announce = false) {
    const scale = normalizeInterfaceScale(value);
    const ratio = scale / 100;
    const root = document.documentElement;
    ["--ui-font-size", "--ui-heading-size", "--ui-subheading-size", "--ui-hint-size", "--ui-control-font-size", "--ui-small-control-font-size", "--ui-compact-control-font-size"].forEach(name => root.style.removeProperty(name));
    root.style.setProperty("--interface-scale", String(ratio));
    root.dataset.interfaceScale = String(scale);
    localStorage.setItem(STORAGE_INTERFACE_SCALE_KEY, String(scale));
    syncInterfaceScaleControls(scale);
    requestAnimationFrame(() => {
      editorCanvasMetricsCache = null;
      drawCanvas();
    });
    if (announce) setStatus(`Interface scale ${scale} percent. Panels and canvas stay stable.`);
    return scale;
  }
  function stepInterfaceScale(direction, announce = true) {
    const current = loadInterfaceScale();
    const index = UI_SCALE_STEPS.indexOf(current);
    const next = UI_SCALE_STEPS[Math.max(0, Math.min(UI_SCALE_STEPS.length - 1, index + direction))];
    return applyInterfaceScale(next, announce);
  }
  function loadCanvasGuideSetting(key, fallback = true) {
    const stored = localStorage.getItem(key);
    return stored === null ? fallback : stored === "1";
  }
  function saveEditorPreferences() {
    editorPreferences = editorPreferencesController.save({ color, showGrid, showOnion });
  }
  function systemThemeMode() { return document.documentElement.dataset.theme === "dark" ? "dark" : "light"; }
  function colorsForInterfaceMode(mode) {
    if (mode === "dark") return DARK_INTERFACE_COLORS;
    if (mode === "custom") return loadCustomInterfaceColors();
    return DEFAULT_INTERFACE_COLORS;
  }
  function setColorInputs(colors) {
    const next = sanitizeInterfaceColors(colors);
    Object.entries(INTERFACE_COLOR_FIELDS).forEach(([key, input]) => { if (input && input.value !== next[key]) input.value = next[key]; });
  }
  function clearInterfaceColorOverrides() {
    ["--paper", "--panel", "--soft", "--soft-2", "--ink", "--shadow", "--inverse-ink", "--active-button-text", "--overlay", "--canvas-bg"].forEach(name => document.documentElement.style.removeProperty(name));
  }
  function applyCustomInterfaceColors(colors, syncInputs = true) {
    const root = document.documentElement;
    const next = sanitizeInterfaceColors(colors);
    const values = {
      "--paper": next.paper,
      "--panel": next.panel,
      "--soft": next.soft,
      "--soft-2": softColor(next.soft, 0.18),
      "--ink": next.ink,
      "--shadow": next.ink,
      "--inverse-ink": next.activeText,
      "--active-button-text": next.activeText,
      "--overlay": `${next.paper}bb`,
      "--canvas-bg": next.panel
    };
    Object.entries(values).forEach(([name, value]) => { if (root.style.getPropertyValue(name) !== value) root.style.setProperty(name, value); });
    if (syncInputs) setColorInputs(next);
  }
  function applyInterfaceSettings(mode = loadInterfaceThemeMode()) {
    if (settingsThemeSelect) settingsThemeSelect.value = mode;
    if (mode === "system") {
      localStorage.setItem(STORAGE_INTERFACE_THEME_KEY, "system");
      document.documentElement.dataset.theme = systemThemeMode();
      clearInterfaceColorOverrides();
      setColorInputs(colorsForInterfaceMode(systemThemeMode()));
      return;
    }
    localStorage.setItem(STORAGE_INTERFACE_THEME_KEY, mode);
    if (mode === "light" || mode === "dark") {
      document.documentElement.dataset.theme = mode;
      clearInterfaceColorOverrides();
      setColorInputs(colorsForInterfaceMode(mode));
      return;
    }
    document.documentElement.dataset.theme = "custom";
    applyCustomInterfaceColors(loadCustomInterfaceColors());
  }
  function queueInterfaceColorApply(colors, delay = 48) {
    pendingInterfaceColors = sanitizeInterfaceColors(colors);
    if (interfaceColorApplyTimer || interfaceColorFrame) return;
    interfaceColorApplyTimer = setTimeout(() => {
      interfaceColorApplyTimer = 0;
      interfaceColorFrame = requestAnimationFrame(() => {
        interfaceColorFrame = 0;
        if (!pendingInterfaceColors) return;
        applyCustomInterfaceColors(pendingInterfaceColors, false);
        pendingInterfaceColors = null;
      });
    }, delay);
  }
  function flushInterfaceColorApply() {
    if (interfaceColorApplyTimer) {
      clearTimeout(interfaceColorApplyTimer);
      interfaceColorApplyTimer = 0;
    }
    if (interfaceColorFrame) {
      cancelAnimationFrame(interfaceColorFrame);
      interfaceColorFrame = 0;
    }
    const colors = pendingInterfaceColors || currentInterfaceInputColors();
    pendingInterfaceColors = null;
    applyCustomInterfaceColors(colors, false);
    return colors;
  }
  function prepareCustomInterfaceEditing() {
    if (settingsThemeSelect && settingsThemeSelect.value !== "custom") settingsThemeSelect.value = "custom";
    if (document.documentElement.dataset.theme !== "custom") document.documentElement.dataset.theme = "custom";
    document.documentElement.classList.add("theme-editing");
    localStorage.setItem(STORAGE_INTERFACE_THEME_KEY, "custom");
  }
  function saveInterfaceColors() {
    prepareCustomInterfaceEditing();
    queueInterfaceColorApply(currentInterfaceInputColors());
    clearTimeout(interfaceColorSaveTimer);
    interfaceColorSaveTimer = setTimeout(() => {
      const colors = flushInterfaceColorApply();
      localStorage.setItem(STORAGE_INTERFACE_COLORS_KEY, JSON.stringify(colors));
      document.documentElement.classList.remove("theme-editing");
    }, 260);
  }
  function changeInterfaceTheme() { applyInterfaceSettings(settingsThemeSelect?.value || "system"); }
  function setOriginalInterfaceTheme(mode) {
    localStorage.setItem(STORAGE_INTERFACE_THEME_KEY, mode);
    applyInterfaceSettings(mode);
    setStatus(mode === "dark" ? "Original dark theme restored." : "Original light theme restored.");
  }
  function resetInterfaceColors() {
    localStorage.setItem(STORAGE_INTERFACE_THEME_KEY, "system");
    applyInterfaceSettings("system");
    setStatus("System theme restored.");
  }
  function saveCurrentInterfacePalette() {
    const name = String(customInterfacePaletteName?.value || "Custom Palette").trim().slice(0, 32) || "Custom Palette";
    const colors = currentInterfaceInputColors();
    const palettes = loadInterfacePalettes();
    const selected = Number(customInterfacePaletteSelect?.value);
    if (Number.isInteger(selected) && selected >= 0 && selected < palettes.length && palettes[selected].name === name) palettes[selected] = { name, colors };
    else palettes.push({ name, colors });
    saveInterfacePalettes(palettes);
    renderInterfacePaletteSelect();
    if (customInterfacePaletteSelect) customInterfacePaletteSelect.value = String(Math.min(palettes.length - 1, 23));
    localStorage.setItem(STORAGE_INTERFACE_COLORS_KEY, JSON.stringify(colors));
    applyInterfaceSettings("custom");
    setStatus("Custom interface palette saved.");
  }
  function applySavedInterfacePalette() {
    const palettes = loadInterfacePalettes();
    const selected = Number(customInterfacePaletteSelect?.value);
    if (!Number.isInteger(selected) || selected < 0 || selected >= palettes.length) return;
    const palette = palettes[selected];
    localStorage.setItem(STORAGE_INTERFACE_COLORS_KEY, JSON.stringify(palette.colors));
    if (customInterfacePaletteName) customInterfacePaletteName.value = palette.name;
    applyInterfaceSettings("custom");
    setStatus("Custom interface palette applied.");
  }
  function deleteSavedInterfacePalette() {
    const palettes = loadInterfacePalettes();
    const selected = Number(customInterfacePaletteSelect?.value);
    if (!Number.isInteger(selected) || selected < 0 || selected >= palettes.length) return;
    palettes.splice(selected, 1);
    saveInterfacePalettes(palettes);
    renderInterfacePaletteSelect();
    setStatus("Custom interface palette deleted.");
  }

  return {
    loadInterfacePalettes, renderInterfacePaletteSelect, syncInterfaceScaleControls, applyInterfaceScale,
    stepInterfaceScale, loadCanvasGuideSetting, saveEditorPreferences, applyInterfaceSettings,
    flushInterfaceColorApply, prepareCustomInterfaceEditing, saveInterfaceColors, changeInterfaceTheme,
    setOriginalInterfaceTheme, resetInterfaceColors, saveCurrentInterfacePalette, applySavedInterfacePalette,
    deleteSavedInterfacePalette
  };
})();
