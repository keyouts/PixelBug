const {
  loadShortcuts, saveShortcuts, normalizeShortcutEvent, shortcutMatches, shortcutForTool, openExportModal,
  closeExportModal, runExportAction, openSettingsModal, closeSettingsModal, renderShortcutSettings,
  setupTools, toolDisplayName, setTool, setTouchToolbarCollapsed, syncTouchLayout, setTouchMode,
  loadTouchMode, resetTouchPointers, touchPointerCenter, cancelTouchCanvasGesture, applyInterfaceScaleAction,
  blockBrowserZoom
} = (() => {
  // Module state
  const STORAGE_TOUCH_KEY = "pixel-bug-touch-mode";
  const STORAGE_TOUCH_HAND_KEY = "pixel-bug-touch-hand";
  const STORAGE_TOUCH_TOOLS_COLLAPSED_KEY = "pixel-bug-touch-tools-collapsed";
  const SHORTCUT_STORAGE_KEY = "pixelbug-shortcuts-v1";
  let lastInterfaceScaleAction = { action: "", time: 0 };

  // Shortcut UI
  function loadShortcuts() {
    try {
      const saved = JSON.parse(localStorage.getItem(SHORTCUT_STORAGE_KEY) || "{}");
      return ShortcutPreferences.sanitize(saved, DEFAULT_SHORTCUTS);
    } catch {
      return ShortcutPreferences.sanitize({}, DEFAULT_SHORTCUTS);
    }
  }
  function saveShortcuts() {
    shortcuts = ShortcutPreferences.sanitize(shortcuts, DEFAULT_SHORTCUTS);
    try { localStorage.setItem(SHORTCUT_STORAGE_KEY, JSON.stringify(shortcuts)); } catch (_err) {}
  }
  function normalizeShortcutEvent(event) {
    const key = String(event.key || "");
    if (!key) return "";
    const lower = key.toLowerCase();
    if (["control", "shift", "alt", "meta"].includes(lower)) return "";
    const parts = [];
    if (event.ctrlKey || event.metaKey) parts.push("Ctrl");
    if (event.altKey) parts.push("Alt");
    if (event.shiftKey && (key.length > 1 || event.ctrlKey || event.metaKey || event.altKey)) parts.push("Shift");
    let label = key === " " ? "Space" : key;
    if (label.length === 1) label = label.toUpperCase();
    if (lower === "escape") label = "Escape";
    if (lower === "delete") label = "Delete";
    if (lower === "backspace") label = "Backspace";
    if (lower === ",") label = ",";
    parts.push(label);
    return parts.join("+");
  }
  function shortcutMatches(event, combo) { return normalizeShortcutEvent(event) === combo; }
  function shortcutForTool(toolId) {
    const key = Object.keys(TOOL_SHORTCUT_ACTIONS).find(action => TOOL_SHORTCUT_ACTIONS[action] === toolId);
    return key ? shortcuts[key] : "";
  }
  function openExportModal() { if (!exportOverlay) return; exportOverlay.hidden = false; exportMenuBtn?.setAttribute("aria-expanded", "true"); }
  function closeExportModal() { if (!exportOverlay) return; exportOverlay.hidden = true; exportMenuBtn?.setAttribute("aria-expanded", "false"); }
  function exportPreflightContext(overrides = {}) {
    return {
      width: projectWidth(),
      height: projectHeight(),
      frames: Math.max(1, state.frames?.length || 1),
      scale: 1,
      ...overrides
    };
  }
  function runExportAction(action, label = "Export", context = {}) {
    closeExportModal();
    if (!exportPreflightController) return Promise.resolve(action());
    return exportPreflightController.open(label, action, exportPreflightContext(context));
  }
  function openSettingsModal() {
    settingsOverlay.hidden = false;
    applyInterfaceSettings();
    syncInterfaceScaleControls();
    syncCanvasGuideControls();
    syncAccessibilityControls();
    syncStabilizeControl();
    renderShortcutSettings();
    renderInterfacePaletteSelect();
    renderProjectHealth();
    renderRecoverySnapshots();
    settingsBtn?.setAttribute("aria-expanded", "true");
  }
  function closeSettingsModal() { settingsOverlay.hidden = true; listeningShortcut = null; settingsBtn?.setAttribute("aria-expanded", "false"); }
  function renderShortcutSettings() {
    if (!shortcutSettingsList) return;
    shortcutSettingsList.innerHTML = "";
    Object.keys(DEFAULT_SHORTCUTS).forEach(action => {
      const row = document.createElement("div");
      row.className = "shortcut-row";
      const label = document.createElement("span");
      label.textContent = SHORTCUT_LABELS[action] || action;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "shortcut-capture";
      button.dataset.action = action;
      button.textContent = listeningShortcut === action ? "Press keys" : (shortcuts[action] || "None");
      button.setAttribute("aria-label", `${SHORTCUT_LABELS[action] || action}. Current shortcut ${shortcuts[action] || "none"}.`);
      button.addEventListener("click", () => {
        listeningShortcut = action;
        if (shortcutSettingsStatus) shortcutSettingsStatus.textContent = `Press the new shortcut for ${SHORTCUT_LABELS[action] || action}.`;
        renderShortcutSettings();
        document.querySelector(`[data-action="${action}"]`)?.focus();
      });
      row.append(label, button);
      shortcutSettingsList.appendChild(row);
    });
  }
  // Tool UI
  function setupTools() {
    const grid = $("#tool-grid");
    grid.innerHTML = "";
    TOOLS.forEach(([id, label, key]) => {
      const b = document.createElement("button");
      b.className = "tool-btn" + (id === tool ? " active" : "");
      b.dataset.tool = id;
      b.type = "button";
      b.setAttribute("aria-pressed", id === tool ? "true" : "false");
      const shortcut = shortcutForTool(id) || key;
      b.setAttribute("aria-label", `${label} tool. Shortcut ${shortcut}.`);
      b.textContent = `${label} ${shortcut}`;
      b.addEventListener("click", () => setTool(id));
      grid.appendChild(b);
    });
  }
  function toolDisplayName(id) { const match = TOOLS.find(([toolId]) => toolId === id); return match ? match[1].toLowerCase() : id; }
  function setTool(id) {
    if (tool === id) return;
    if (selectionDrag?.mode === "polygon") cancelPolygonSelection();
    tool = id;
    if (keyboardShapeStart) {
      keyboardShapeStart = null;
      previewLayer = null;
      previewLayerOwner = "";
      previewLayerPoints.clear();
    }
    document.querySelectorAll(".tool-btn").forEach(btn => {
      const active = btn.dataset.tool === id;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    setStatus(`${toolDisplayName(id)} selected.`);
  }
  function moveTouchUtilityDock(enabled) {
    if (!quickActionsDock || !paletteDock || !toolsPanel) return;
    if (enabled) {
      quickActionsDock.classList.add("touch-utility-dock");
      paletteDock.insertAdjacentElement("afterend", quickActionsDock);
      return;
    }
    quickActionsDock.classList.remove("touch-utility-dock");
    if (quickActionsHome.parentNode) quickActionsHome.parentNode.insertBefore(quickActionsDock, quickActionsHome.nextSibling);
  }
  // Collapse state
  function touchLayoutIsActive() {
    return touchMode && !printMode && !playModeScreen && !voxelModeScreen && !modMode;
  }
  function setTouchToolbarCollapsed(collapsed, announce = false) {
    touchToolsCollapsed = Boolean(collapsed);
    const active = touchLayoutIsActive();
    document.body.classList.toggle("touch-tools-collapsed", active && touchToolsCollapsed);
    touchToolbarCollapseBtn.hidden = !active;
    touchToolbarCollapseBtn.setAttribute("aria-expanded", String(active && !touchToolsCollapsed));
    touchToolbarCollapseBtn.setAttribute("aria-label", touchToolsCollapsed ? "Show bottom touch tools" : "Hide bottom touch tools");
    touchToolbarCollapseBtn.innerHTML = `${touchToolsCollapsed ? "⌃" : "⌄"}<span class="sr-only">${touchToolsCollapsed ? " Show bottom touch tools" : " Hide bottom touch tools"}</span>`;
    localStorage.setItem(STORAGE_TOUCH_TOOLS_COLLAPSED_KEY, touchToolsCollapsed ? "1" : "0");
    if (announce) setStatus(touchToolsCollapsed ? "Bottom touch toolbar minimized." : "Bottom touch toolbar expanded.");
  }
  function syncTouchLayout() {
    const active = touchLayoutIsActive();
    document.body.classList.toggle("touch-mode", active);
    document.body.classList.toggle("left-hand-touch", active && leftHandTouchMode);
    moveTouchUtilityDock(active);
    setTouchToolbarCollapsed(touchToolsCollapsed, false);
  }
  // Touch controls
  function setTouchMode(enabled, announce = true, hand = leftHandTouchMode ? "left" : "right") {
    resetTouchPointers();
    touchMode = Boolean(enabled);
    leftHandTouchMode = touchMode && hand === "left";
    touchToggleBtn?.setAttribute("aria-pressed", String(touchMode));
    leftHandedToggleBtn?.setAttribute("aria-pressed", String(leftHandTouchMode));
    if (touchToggleBtn) touchToggleBtn.innerHTML = `Touch Toggle<span class="sr-only">, currently ${touchMode ? "on" : "off"}</span>`;
    if (leftHandedToggleBtn) {
      leftHandedToggleBtn.disabled = !touchMode;
      leftHandedToggleBtn.innerHTML = `Left<span class="sr-only"> handed touch layout, currently ${leftHandTouchMode ? "on" : "off"}</span>`;
    }
    localStorage.setItem(STORAGE_TOUCH_KEY, touchMode ? "1" : "0");
    localStorage.setItem(STORAGE_TOUCH_HAND_KEY, leftHandTouchMode ? "left" : "right");
    syncTouchLayout();
    if (announce) {
      const message = touchMode
        ? (leftHandTouchMode ? "Touch Toggle on with left handed layout. Palette and utility controls are on the right side." : "Touch Toggle on. Controls are larger and touch input is safer.")
        : "Touch Toggle off. Desktop controls restored.";
      setStatus(message);
    }
  }
  function loadTouchMode() {
    const savedHand = localStorage.getItem(STORAGE_TOUCH_HAND_KEY) === "left" ? "left" : "right";
    touchToolsCollapsed = localStorage.getItem(STORAGE_TOUCH_TOOLS_COLLAPSED_KEY) === "1";
    setTouchMode(localStorage.getItem(STORAGE_TOUCH_KEY) === "1", false, savedHand);
  }
  function resetTouchPointers() {
    touchPointers.clear();
    touchPan = null;
  }
  function touchPointerCenter() {
    const points = Array.from(touchPointers.values());
    if (points.length < 2) return null;
    return { x: points.reduce((sum, point) => sum + point.x, 0) / points.length, y: points.reduce((sum, point) => sum + point.y, 0) / points.length };
  }
  function cancelTouchCanvasGesture() {
    rollbackPendingHistory();
    drawing = false; cancelShapePreview(); previewLayer = null; previewLayerOwner = ""; previewLayerPoints.clear(); resetStabilizePointer();
    if (selectionDrag?.mode !== "polygon") { selectionDrag = null; selectionPath = []; selectionPolygonHover = null; }
    if (tool === "clone") photoshopWorkflowController.endClone();
  }
  // Zoom guard
  function interfaceScaleActionFromEvent(event) {
    if (!(event.ctrlKey || event.metaKey)) return "";
    const key = String(event.key || "").toLowerCase();
    const code = String(event.code || "").toLowerCase();
    if (["0", "numpad0"].includes(key) || code === "numpad0") return "reset";
    if (["+", "="].includes(key) || ["equal", "numpadadd"].includes(code)) return "in";
    if (key === "-" || ["minus", "numpadsubtract"].includes(code)) return "out";
    return "";
  }
  function applyInterfaceScaleAction(action) {
    if (!["in", "out", "reset"].includes(action)) return false;
    const now = performance.now();
    if (lastInterfaceScaleAction.action === action && now - lastInterfaceScaleAction.time < 80) return true;
    lastInterfaceScaleAction = { action, time: now };
    if (action === "reset") applyInterfaceScale(100, true);
    else stepInterfaceScale(action === "in" ? 1 : -1, true);
    return true;
  }
  function blockBrowserZoom(event) {
    const action = interfaceScaleActionFromEvent(event);
    if (!action) return false;
    event.preventDefault();
    event.stopPropagation();
    applyInterfaceScaleAction(action);
    return true;
  }

  return {
    loadShortcuts, saveShortcuts, normalizeShortcutEvent, shortcutMatches, shortcutForTool, openExportModal,
    closeExportModal, runExportAction, openSettingsModal, closeSettingsModal, renderShortcutSettings,
    setupTools, toolDisplayName, setTool, setTouchToolbarCollapsed, syncTouchLayout, setTouchMode,
    loadTouchMode, resetTouchPointers, touchPointerCenter, cancelTouchCanvasGesture, applyInterfaceScaleAction,
    blockBrowserZoom
  };
})();
