const {
  getPixel, getPointerGridPosition, stabilizedAxis, resetStabilizePointer, stabilizedFreehandActive,
  applyFreehandPoint, applyStabilizedFreehand, syncStabilizeControl, setStabilizeEnabled, handleCanvasKeydown,
  syncCanvasGuideControls, updateCanvasGuideSettings, syncAccessibilityControls, updateAccessibilitySettings,
  mirroredPoints, setPixel, setPixelDirect, paintPixel
} = (() => {
  // Module state
  let stabilizePointerState = null;

  // Drawing input
  function getPixel(e) {
    const r = canvas.getBoundingClientRect(), c = cellSize();
    return { x: Math.max(0, Math.min(projectWidth() - 1, Math.floor((e.clientX - r.left) * (canvas.width / r.width) / c))), y: Math.max(0, Math.min(projectHeight() - 1, Math.floor((e.clientY - r.top) * (canvas.height / r.height) / c))) };
  }
  function getPointerGridPosition(e) {
    const r = canvas.getBoundingClientRect(), c = cellSize();
    const x = (e.clientX - r.left) * (canvas.width / r.width) / c;
    const y = (e.clientY - r.top) * (canvas.height / r.height) / c;
    return {
      x: Math.max(0, Math.min(projectWidth() - 0.001, x)),
      y: Math.max(0, Math.min(projectHeight() - 0.001, y))
    };
  }
  function stabilizedAxis(value, current, maximum) {
    const margin = 0.18;
    if (value >= current - margin && value < current + 1 + margin) return current;
    return Math.max(0, Math.min(maximum, Math.floor(value)));
  }
  function resetStabilizePointer(e) {
    if (!e) {
      stabilizePointerState = null;
      return null;
    }
    const raw = getPointerGridPosition(e);
    const point = getPixel(e);
    stabilizePointerState = { samples: [raw], point: { ...point }, drawn: { ...point } };
    return point;
  }
  function stabilizedPointerPoint(e, final = false) {
    if (!stabilizePointerState) return resetStabilizePointer(e);
    const raw = getPointerGridPosition(e);
    stabilizePointerState.samples.push(raw);
    if (stabilizePointerState.samples.length > 3) stabilizePointerState.samples.shift();
    let weight = 1;
    let total = 0;
    let x = 0;
    let y = 0;
    stabilizePointerState.samples.forEach(sample => {
      x += sample.x * weight;
      y += sample.y * weight;
      total += weight;
      weight *= 2;
    });
    const averaged = final ? raw : { x: x / total, y: y / total };
    stabilizePointerState.point = {
      x: stabilizedAxis(averaged.x, stabilizePointerState.point.x, projectWidth() - 1),
      y: stabilizedAxis(averaged.y, stabilizePointerState.point.y, projectHeight() - 1)
    };
    return stabilizePointerState.point;
  }
  function stabilizedFreehandActive() { return stabilizeEnabled && (tool === "pencil" || tool === "eraser") && !(tool === "pencil" && tileStampMode && activeTile()); }
  function applyFreehandPoint(point) { if (tool === "pencil") stampBrush(point.x, point.y, color, layer().pixels); else if (tool === "eraser") setPixel(point.x, point.y, null, layer().pixels); }
  function applyFreehandSegment(start, end) { DrawingTools.linePoints(start, end).forEach(applyFreehandPoint); }
  function applyStabilizedFreehand(e, final = false) {
    if (!stabilizePointerState) resetStabilizePointer(e);
    const point = stabilizedPointerPoint(e, final);
    const previous = stabilizePointerState.drawn;
    if (point.x === previous.x && point.y === previous.y) return false;
    applyFreehandSegment(previous, point);
    stabilizePointerState.drawn = { ...point };
    scheduleCanvasDraw();
    return true;
  }
  function syncStabilizeControl() {
    if (settingsStabilize) settingsStabilize.checked = stabilizeEnabled;
  }
  function setStabilizeEnabled(enabled, announce = true) {
    stabilizeEnabled = Boolean(enabled);
    resetStabilizePointer();
    resetVoxelStabilizePointer();
    resetVoxelPreviewStabilizePointer();
    localStorage.setItem(STORAGE_STABILIZE_KEY, stabilizeEnabled ? "1" : "0");
    syncStabilizeControl();
    if (announce) setStatus(stabilizeEnabled ? "Pointer stabilization enabled for Base Mode and Voxel Mode painting." : "Pointer stabilization disabled. Painting uses direct pointer input.");
  }
  function scrollKeyboardCursorIntoView() {
    const frameElement = canvas.closest(".canvas-frame");
    if (!frameElement) return;
    const x = canvas.offsetLeft + (keyboardCursor.x + 0.5) * canvas.offsetWidth / projectWidth();
    const y = canvas.offsetTop + (keyboardCursor.y + 0.5) * canvas.offsetHeight / projectHeight();
    const margin = 28;
    if (x < frameElement.scrollLeft + margin) frameElement.scrollLeft = Math.max(0, x - margin);
    else if (x > frameElement.scrollLeft + frameElement.clientWidth - margin) frameElement.scrollLeft = x - frameElement.clientWidth + margin;
    if (y < frameElement.scrollTop + margin) frameElement.scrollTop = Math.max(0, y - margin);
    else if (y > frameElement.scrollTop + frameElement.clientHeight - margin) frameElement.scrollTop = y - frameElement.clientHeight + margin;
  }
  function updateKeyboardShapePreview() {
    if (!keyboardShapeStart || !["line", "rect", "ellipse"].includes(tool)) return;
    previewLayer = blankPixels(projectWidth(), projectHeight());
    previewLayerOwner = "keyboard";
    previewLayerPoints.clear();
    drawShape(keyboardShapeStart, keyboardCursor, previewLayer);
  }
  function moveKeyboardCursor(dx, dy, extendSelection) {
    const previous = { ...clampKeyboardCursor() };
    keyboardCursor = clampPixelPoint(previous.x + dx, previous.y + dy);
    if (extendSelection) {
      if (!keyboardSelectionAnchor) keyboardSelectionAnchor = previous;
      selectionBox = makeSelectionBox(keyboardSelectionAnchor, keyboardCursor);
    } else {
      keyboardSelectionAnchor = null;
    }
    updateKeyboardShapePreview();
    drawCanvas();
    scrollKeyboardCursorIntoView();
    announceKeyboardCursor(extendSelection ? "Selection extended." : keyboardShapeStart ? "Shape endpoint moved." : "Cursor moved.");
  }
  function finishKeyboardCanvasEdit(message) {
    invalidateArtworkCaches();
    drawCanvas();
    renderFrames();
    saveLocal();
    announceKeyboardCursor(message);
  }
  function applyKeyboardCanvasTool() {
    const point = clampKeyboardCursor();
    if (["line", "rect", "ellipse"].includes(tool)) {
      if (!keyboardShapeStart) {
        keyboardShapeStart = { ...point };
        updateKeyboardShapePreview();
        drawCanvas();
        announceKeyboardCursor(`${toolDisplayName(tool)} start point set.`);
        return;
      }
      pushHistory();
      clearLayerSource();
      drawShape(keyboardShapeStart, point, layer().pixels);
      keyboardShapeStart = null;
      previewLayer = null;
      previewLayerOwner = "";
      previewLayerPoints.clear();
      finishKeyboardCanvasEdit(`${toolDisplayName(tool)} completed.`);
      return;
    }
    if (tool === "select") {
      keyboardSelectionAnchor = { ...point };
      selectionBox = { x: point.x, y: point.y, w: 1, h: 1 };
      drawCanvas();
      announceKeyboardCursor("Selection started. Hold Shift and use arrow keys to extend it.");
      return;
    }
    if (tool === "eyedropper") {
      const sampled = canvasPixelColorAt(point.x, point.y);
      if (sampled) pickColor(point.x, point.y);
      announceKeyboardCursor(sampled ? "Color sampled." : "No color at the cursor.");
      return;
    }
    if (tool === "magicEraser") { pushHistory(); clearLayerSource(); const changed = photoshopWorkflowController.eraseConnected(point); if (!changed) { cancelPendingHistory(); announceKeyboardCursor("No painted color at the cursor."); return; } setLayerSource(layer()); finishKeyboardCanvasEdit(`Magic eraser cleared ${changed} pixel${changed === 1 ? "" : "s"}.`); return; }
    if (tool === "clone") { if (!photoshopWorkflowController.hasCloneSource()) { announceKeyboardCursor("Set a clone source with Alt and pointer input first."); return; } pushHistory(); clearLayerSource(); photoshopWorkflowController.beginClone(point); photoshopWorkflowController.endClone(); finishKeyboardCanvasEdit("Clone stamp applied."); return; }
    if (tool === "text" && !String(pixelTextInput?.value || "").trim()) {
      setStatus("Enter text before stamping.");
      announceKeyboardCursor("Text was not applied because the text field is empty.");
      return;
    }
    if (tool === "move") { announceKeyboardCursor(selectionBox ? "Use the arrow keys to nudge the selection." : "Drag the canvas to move the active layer."); return; }
    pushHistory();
    if (tool !== "eyedropper") clearLayerSource();
    const target = layer().pixels;
    if (tool === "pencil" && tileStampMode && activeTile()) stampTileAt(point.x, point.y);
    else if (tool === "pencil") stampBrush(point.x, point.y, color, target);
    else if (tool === "eraser") setPixel(point.x, point.y, null, target);
    else if (tool === "fill") floodFill(point.x, point.y, target[point.y][point.x], color, target);
    else if (tool === "text") stampPixelText(point.x, point.y);
    finishKeyboardCanvasEdit(`${toolDisplayName(tool)} applied.`);
  }
  function handleCanvasKeydown(event) {
    const moves = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1]
    };
    if (moves[event.key]) {
      event.preventDefault();
      event.stopPropagation();
      if (tool === "move" && selectionBox) {
        const amount = event.shiftKey ? 8 : 1;
        nudgeSelection(moves[event.key][0] * amount, moves[event.key][1] * amount, event.altKey);
      } else moveKeyboardCursor(moves[event.key][0], moves[event.key][1], event.shiftKey);
      return;
    }
    if ((event.key === "Enter" || event.code === "Space") && selectionDrag?.mode === "polygon") {
      event.preventDefault();
      event.stopPropagation();
      finishPolygonSelection();
      return;
    }
    if (event.key === "Enter" || event.code === "Space") {
      event.preventDefault();
      event.stopPropagation();
      applyKeyboardCanvasTool();
      return;
    }
    if (event.key === "Escape" && selectionDrag?.mode === "polygon") {
      event.preventDefault();
      event.stopPropagation();
      cancelPolygonSelection();
      return;
    }
    if (event.key === "Escape" && keyboardShapeStart) {
      event.preventDefault();
      event.stopPropagation();
      keyboardShapeStart = null;
      previewLayer = null;
      previewLayerOwner = "";
      previewLayerPoints.clear();
      drawCanvas();
      announceKeyboardCursor("Shape preview cancelled.");
    }
  }
  function syncCanvasGuideControls() {
    if (settingsCanvasCrosshair) settingsCanvasCrosshair.checked = canvasCrosshairEnabled;
    if (settingsCanvasHighContrast) settingsCanvasHighContrast.checked = canvasHighContrastEnabled;
  }
  function updateCanvasGuideSettings() {
    canvasCrosshairEnabled = Boolean(settingsCanvasCrosshair?.checked);
    canvasHighContrastEnabled = Boolean(settingsCanvasHighContrast?.checked);
    localStorage.setItem(STORAGE_CANVAS_CROSSHAIR_KEY, canvasCrosshairEnabled ? "1" : "0");
    localStorage.setItem(STORAGE_CANVAS_HIGH_CONTRAST_KEY, canvasHighContrastEnabled ? "1" : "0");
    drawCanvas();
    announceKeyboardCursor("Keyboard canvas guides updated.");
  }
  function syncAccessibilityControls() {
    if (settingsReducedMotion) settingsReducedMotion.checked = accessibilityPreferences.reduceMotion;
    if (settingsStrongFocus) settingsStrongFocus.checked = accessibilityPreferences.strongFocus;
    if (settingsLargeTargets) settingsLargeTargets.checked = accessibilityPreferences.largeTargets;
    if (settingsFontPreset) settingsFontPreset.value = accessibilityPreferences.fontPreset;
    if (settingsBoldText) settingsBoldText.checked = accessibilityPreferences.boldText;
    if (settingsTextSize) settingsTextSize.value = accessibilityPreferences.textSize;
    if (settingsTextWeight) settingsTextWeight.value = accessibilityPreferences.textWeight;
    if (settingsLineSpacing) settingsLineSpacing.value = accessibilityPreferences.lineSpacing;
    if (settingsLetterSpacing) settingsLetterSpacing.value = accessibilityPreferences.letterSpacing;
    if (settingsReduceItalics) settingsReduceItalics.checked = accessibilityPreferences.reduceItalics;
    if (settingsHighContrast) settingsHighContrast.checked = accessibilityPreferences.highContrast;
    if (settingsReduceTransparency) settingsReduceTransparency.checked = accessibilityPreferences.reduceTransparency;
    if (settingsReduceShadows) settingsReduceShadows.checked = accessibilityPreferences.reduceShadows;
    if (settingsClearerSelection) settingsClearerSelection.checked = accessibilityPreferences.clearerSelection;
    if (settingsAnnounceActions) settingsAnnounceActions.checked = accessibilityPreferences.announceActions;
    statusBox?.setAttribute("aria-live", accessibilityPreferences.announceActions ? "polite" : "off");
    if (fontSettingsSample) {
      fontSettingsSample.style.fontFamily = AccessibilityPreferences.FONT_PRESETS[accessibilityPreferences.fontPreset];
      fontSettingsSample.style.fontSize = `calc(1rem * ${AccessibilityPreferences.TEXT_SIZE_PRESETS[accessibilityPreferences.textSize]})`;
      fontSettingsSample.style.fontWeight = String(accessibilityPreferences.boldText ? 900 : AccessibilityPreferences.WEIGHT_PRESETS[accessibilityPreferences.textWeight]);
      fontSettingsSample.style.lineHeight = String(AccessibilityPreferences.LINE_SPACING_PRESETS[accessibilityPreferences.lineSpacing]);
      fontSettingsSample.style.letterSpacing = AccessibilityPreferences.LETTER_SPACING_PRESETS[accessibilityPreferences.letterSpacing];
      fontSettingsSample.style.fontStyle = accessibilityPreferences.reduceItalics ? "normal" : "italic";
    }
  }
  function updateAccessibilitySettings() {
    const previousMotion=accessibilityPreferences.reduceMotion;
    accessibilityPreferences = AccessibilityPreferences.save({
      reduceMotion: Boolean(settingsReducedMotion?.checked),
      strongFocus: Boolean(settingsStrongFocus?.checked),
      largeTargets: Boolean(settingsLargeTargets?.checked),
      fontPreset: settingsFontPreset?.value,
      boldText: Boolean(settingsBoldText?.checked),
      textSize: settingsTextSize?.value,
      textWeight: settingsTextWeight?.value,
      lineSpacing: settingsLineSpacing?.value,
      letterSpacing: settingsLetterSpacing?.value,
      reduceItalics: Boolean(settingsReduceItalics?.checked),
      highContrast: Boolean(settingsHighContrast?.checked),
      reduceTransparency: Boolean(settingsReduceTransparency?.checked),
      reduceShadows: Boolean(settingsReduceShadows?.checked),
      clearerSelection: Boolean(settingsClearerSelection?.checked),
      announceActions: Boolean(settingsAnnounceActions?.checked)
    });
    AccessibilityPreferences.apply(accessibilityPreferences);
    if(previousMotion!==accessibilityPreferences.reduceMotion){updatePlayPreferences({...playPreferences,reduceMotion:accessibilityPreferences.reduceMotion});playPreferencesPanel?.sync(playPreferences);}
    syncAccessibilityControls();
    requestAnimationFrame(() => { editorCanvasMetricsCache = ""; drawCanvas(); });
    if (accessibilitySettingsStatus) accessibilitySettingsStatus.textContent = "Accessibility preferences updated.";
    setStatus("Accessibility preferences updated.");
  }
  function mirroredPoints(x, y) {
    if (symmetryMode === "off") return [{ x, y }];
    const w = projectWidth(), h = projectHeight();
    const points = [{ x, y }];
    if (symmetryMode === "vertical" || symmetryMode === "both" || symmetryMode === "quad") points.push({ x: w - 1 - x, y });
    if (symmetryMode === "horizontal" || symmetryMode === "both" || symmetryMode === "quad") points.push({ x, y: h - 1 - y });
    if (symmetryMode === "both" || symmetryMode === "quad") points.push({ x: w - 1 - x, y: h - 1 - y });
    return points.filter((point, index, list) => list.findIndex(other => other.x === point.x && other.y === point.y) === index);
  }
  function setPixel(x, y, c, target = layer().pixels) {
    const half = Math.floor(brushSize / 2);
    for (let yy = y - half; yy <= y + half; yy++) for (let xx = x - half; xx <= x + half; xx++) mirroredPoints(xx, yy).forEach(point => paintPixel(point.x, point.y, c, target));
  }
  function setPixelDirect(x, y, c, target = layer().pixels) {
    const w = projectWidth(), h = projectHeight();
    if (x < 0 || y < 0 || x >= w || y >= h || !target[y] || target[y][x] === c) return false;
    const previous = target[y][x];
    target[y][x] = c;
    pixelPaintTracker.noteMutation(target, previous, c);
    if (target === previewLayer) {
      const pointKey = y * w + x;
      if (c) previewLayerPoints.add(pointKey);
      else previewLayerPoints.delete(pointKey);
    }
    updatePixelBufferPixel(target, x, y, c);
    if (drawing && target === layer().pixels) canvasStrokeTracker.note(x, y);
    return true;
  }
  function paintPixel(x, y, c, target = layer().pixels) {
    const w = projectWidth(), h = projectHeight();
    if (x < 0 || y < 0 || x >= w || y >= h || !target[y] || target[y][x] === c) return false;
    if (target === layer().pixels && activeLayerRecord()?.alphaLock && (!target[y][x] || !c)) return false;
    return setPixelDirect(x, y, c, target);
  }

  return {
    getPixel, getPointerGridPosition, stabilizedAxis, resetStabilizePointer, stabilizedFreehandActive,
    applyFreehandPoint, applyStabilizedFreehand, syncStabilizeControl, setStabilizeEnabled, handleCanvasKeydown,
    syncCanvasGuideControls, updateCanvasGuideSettings, syncAccessibilityControls, updateAccessibilitySettings,
    mirroredPoints, setPixel, setPixelDirect, paintPixel
  };
})();
