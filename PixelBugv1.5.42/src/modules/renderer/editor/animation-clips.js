const {
  activeAnimationClip, renderAnimationControls, saveAnimationClip, createAnimationClip, deleteAnimationClip,
  applyAnimationRangeDuration, linkActiveCelToPrevious, unlinkActiveCel, mergeLayerDown, flattenFrameLayers,
  transformActiveLayer, adjustActiveLayerColor, desaturateActiveLayer, invertActiveLayerColors,
  cropProjectCanvas, trimProjectCanvas, resizeProjectSpace, applyCanvasScalePercent,
  applyCanvasScaleMultiplier, resampleProjectNearest, transformProjectCanvas, renderPaletteTools,
  extractProjectPalette, addPaletteRamp, sortActivePalette, remapPaletteFrames, swapPaletteFrames,
  applyPixelMatchingOperation, applyThresholdOperation, applyPosterizeOperation, applyGradientMapOperation,
  applyPaletteMapOperation, offsetActiveLayer
} = (() => {
  function activeAnimationClip() {
    normalizeProject();
    return state.animation.clips.find(clip => clip.id === state.animation.activeClipId) || state.animation.clips[0];
  }
  function renderAnimationControls() {
    if (!animationClipSelect) return;
    const clip = activeAnimationClip();
    animationClipSelect.innerHTML = "";
    state.animation.clips.forEach(item => {
      const option = document.createElement("option");
      option.value = item.id;
      option.textContent = `${item.name} · ${item.start + 1}-${item.end + 1}`;
      option.selected = item.id === clip.id;
      animationClipSelect.appendChild(option);
    });
    animationClipNameInput.value = clip.name;
    animationClipStartInput.max = String(state.frames.length);
    animationClipEndInput.max = String(state.frames.length);
    animationClipStartInput.value = String(clip.start + 1);
    animationClipEndInput.value = String(clip.end + 1);
    animationClipLoopSelect.value = clip.loop;
    animationBatchDurationInput.value = String(frame().duration);
    frameTagInput.value = frame().tag || "";
    const record = activeLayerRecord();
    if (animationLinkCelBtn) animationLinkCelBtn.disabled = state.activeFrame < 1;
    if (animationUnlinkCelBtn) animationUnlinkCelBtn.disabled = Number(record?.linkedFrame) < 0;
  }
  function saveAnimationClip() {
    pushHistory();
    const existing = activeAnimationClip();
    const start = Math.max(0, Math.min(Number(animationClipStartInput.value) - 1 || 0, state.frames.length - 1));
    const end = Math.max(start, Math.min(Number(animationClipEndInput.value) - 1 || start, state.frames.length - 1));
    existing.name = String(animationClipNameInput.value || existing.name || "Clip").slice(0, 32);
    existing.start = start;
    existing.end = end;
    existing.loop = ["loop", "once", "pingpong"].includes(animationClipLoopSelect.value) ? animationClipLoopSelect.value : "loop";
    renderAll();
    setStatus(`Animation clip ${existing.name} saved.`);
  }
  function createAnimationClip() {
    const id = `clip-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const clip = { id, name: String(animationClipNameInput.value || `Clip ${state.animation.clips.length + 1}`).slice(0, 32), start: state.activeFrame, end: state.activeFrame, loop: "loop" };
    state.animation.clips.push(clip);
    state.animation.activeClipId = id;
    renderAnimationControls();
  }
  function deleteAnimationClip() {
    if (state.animation.clips.length <= 1) return setStatus("At least one animation clip is required.");
    pushHistory();
    const index = state.animation.clips.findIndex(clip => clip.id === state.animation.activeClipId);
    state.animation.clips.splice(Math.max(0, index), 1);
    state.animation.activeClipId = state.animation.clips[Math.max(0, index - 1)]?.id || state.animation.clips[0].id;
    renderAll();
    setStatus("Animation clip deleted.");
  }
  function applyAnimationRangeDuration() {
    const clip = activeAnimationClip();
    const duration = Math.max(20, Math.min(Number(animationBatchDurationInput.value) || 120, 10000));
    pushHistory();
    for (let index = clip.start; index <= clip.end; index++) state.frames[index].duration = duration;
    renderAll();
    setStatus(`${clip.name} frame durations set to ${duration}ms.`);
  }
  function linkActiveCelToPrevious() {
    if (state.activeFrame < 1) return setStatus("The first frame cannot link backward.");
    pushHistory();
    const record = activeLayerRecord();
    const sourceFrame = state.activeFrame - 1;
    record.linkedFrame = sourceFrame;
    record.linkedLayer = Math.min(state.activeLayer, state.frames[sourceFrame].layers.length - 1);
    renderAll();
    setStatus(`Cel linked to frame ${sourceFrame + 1}.`);
  }
  function unlinkActiveCel() {
    const record = activeLayerRecord();
    if (Number(record.linkedFrame) < 0) return setStatus("This cel is not linked.");
    pushHistory();
    const source = resolveLinkedLayer(record, state.activeFrame, state.activeLayer);
    record.pixels = clone(source.pixels);
    setLayerSource(record);
    record.linkedFrame = -1;
    record.linkedLayer = -1;
    renderAll();
    setStatus("Cel unlinked with its current pixels preserved.");
  }
  function canvasPixelsFromLayers(layers) {
    const canvasElement = document.createElement("canvas");
    canvasElement.width = projectWidth();
    canvasElement.height = projectHeight();
    const canvasContext = canvasElement.getContext("2d", { willReadFrequently: true });
    canvasContext.imageSmoothingEnabled = false;
    let clipBasePixels = null;
    layers.forEach((item, index) => {
      const pixels = layerPlayablePixels(item, state.activeFrame, index);
      if (!item.clipping) clipBasePixels = pixels;
      if (!item.visible) return;
      canvasContext.globalCompositeOperation = normalizeBlendMode(item.blendMode);
      drawPixelGrid(item.clipping && clipBasePixels ? clippedLayerPixels(pixels, clipBasePixels) : pixels, item.opacity ?? 1, canvasContext);
    });
    return canvasToTransparentPixels(canvasElement);
  }
  function mergeLayerDown() {
    if (state.activeLayer <= 0) return setStatus("There is no layer below to merge.");
    pushHistory();
    const layers = frame().layers;
    const lowerIndex = state.activeLayer - 1;
    const mergedPixels = canvasPixelsFromLayers([layers[lowerIndex], layers[state.activeLayer]]);
    const merged = newLayer(projectWidth(), `${layers[lowerIndex].name} + ${layers[state.activeLayer].name}`, projectHeight());
    merged.pixels = mergedPixels;
    setLayerSource(merged);
    merged.groupId = layers[lowerIndex].groupId || layers[state.activeLayer].groupId || null;
    layers.splice(lowerIndex, 2, merged);
    state.activeLayer = lowerIndex;
    renderAll();
    setStatus("Layers merged.");
  }
  function flattenFrameLayers() {
    if (frame().layers.length <= 1) return setStatus("The frame is already flat.");
    pushHistory();
    const merged = newLayer(projectWidth(), "Flattened", projectHeight());
    merged.pixels = flattenedPixels(frame());
    setLayerSource(merged);
    frame().layers = [merged];
    state.activeLayer = 0;
    renderAll();
    setStatus("Visible frame layers flattened.");
  }
  function transformActiveLayer(action) {
    pushHistory();
    const target = layer();
    if (action === "flipH") target.pixels = EditorFeatures.flipGrid(target.pixels, true);
    else if (action === "flipV") target.pixels = EditorFeatures.flipGrid(target.pixels, false);
    else {
      const rotated = EditorFeatures.rotateGrid(target.pixels, projectWidth(), projectHeight());
      target.pixels = EditorFeatures.resizeGridCanvas(rotated, projectHeight(), projectWidth(), projectWidth(), projectHeight(), "center");
    }
    setLayerSource(target);
    renderAll();
    setStatus("Layer transformed.");
  }
  function adjustActiveLayerColor() { photoshopWorkflowController.adjustLayerColor(); } function desaturateActiveLayer() { photoshopWorkflowController.desaturateLayer(); } function invertActiveLayerColors() { photoshopWorkflowController.invertLayer(); }


  function resetCanvasSelection() {
    selectionBox = null;
    selectionMask = null;
    lastSelectionMask = null;
    selectionPath = [];
    selectionDrag = null;
    selectionPolygonHover = null;
    keyboardSelectionAnchor = null;
    updateSelectionStatus();
  }
  function applyProjectCanvasTransform(nextWidth, nextHeight, transform) {
    const width = projectWidth();
    const height = projectHeight();
    pushHistory();
    state.frames.forEach(projectFrame => projectFrame.layers.forEach(projectLayer => {
      projectLayer.pixels = transform(projectLayer.pixels, width, height);
      projectLayer.sourcePixels = clone(projectLayer.pixels);
      projectLayer.sourceWidth = nextWidth;
      projectLayer.sourceHeight = nextHeight;
      projectLayer.sourceSize = Math.max(nextWidth, nextHeight);
    }));
    state.width = nextWidth;
    state.height = nextHeight;
    state.size = Math.max(nextWidth, nextHeight);
    editorCanvasMetricsCache = null;
    resetCanvasSelection();
    normalizeProject();
    syncControls();
    renderAll();
  }
  function cropProjectCanvas(box) {
    if (!box || box.w < 1 || box.h < 1) return setStatus("Nothing is available to crop.");
    applyProjectCanvasTransform(box.w, box.h, pixels => EditorFeatures.cropGrid(pixels, box));
    setStatus(`Canvas cropped to ${box.w} × ${box.h}.`);
  }
  function trimProjectCanvas() {
    const bounds = EditorFeatures.projectBounds(state, projectWidth(), projectHeight());
    cropProjectCanvas(bounds);
  }
  function resizeProjectSpace() {
    const width = Math.max(1, Math.min(Number(canvasOperationWidthInput.value) || projectWidth(), 512));
    const height = Math.max(1, Math.min(Number(canvasOperationHeightInput.value) || projectHeight(), 512));
    const anchors = ["top-left", "top-center", "top-right", "middle-left", "center", "middle-right", "bottom-left", "bottom-center", "bottom-right"];
    const anchor = anchors.includes(canvasOperationAnchorSelect.value) ? canvasOperationAnchorSelect.value : "center";
    applyProjectCanvasTransform(width, height, (pixels, oldWidth, oldHeight) => EditorFeatures.resizeGridCanvas(pixels, oldWidth, oldHeight, width, height, anchor));
    setStatus(`Canvas space resized to ${width} × ${height}.`);
  }
  // Canvas scaling
  function setCanvasScaleDimensions(factor) {
    const scale = Math.max(0.01, Number(factor) || 1);
    if (canvasOperationWidthInput) canvasOperationWidthInput.value = String(Math.max(1, Math.min(512, Math.round(projectWidth() * scale))));
    if (canvasOperationHeightInput) canvasOperationHeightInput.value = String(Math.max(1, Math.min(512, Math.round(projectHeight() * scale))));
  }
  function applyCanvasScalePercent() {
    const percent = Math.max(1, Number(canvasScalePercentSelect?.value) || 100);
    setCanvasScaleDimensions(percent / 100);
    if (canvasScaleMultiplierInput && Number.isInteger(percent / 100)) canvasScaleMultiplierInput.value = String(Math.max(1, percent / 100));
  }
  function applyCanvasScaleMultiplier() {
    const multiplier = Math.max(1, Math.min(16, Math.round(Number(canvasScaleMultiplierInput?.value) || 1)));
    if (canvasScaleMultiplierInput) canvasScaleMultiplierInput.value = String(multiplier);
    setCanvasScaleDimensions(multiplier);
    if (canvasScalePercentSelect && [25, 50, 100, 200, 300, 400].includes(multiplier * 100)) canvasScalePercentSelect.value = String(multiplier * 100);
  }
  function resampleProjectNearest() {
    const width = Math.max(1, Math.min(Number(canvasOperationWidthInput.value) || projectWidth(), 512));
    const height = Math.max(1, Math.min(Number(canvasOperationHeightInput.value) || projectHeight(), 512));
    applyProjectCanvasTransform(width, height, (pixels, oldWidth, oldHeight) => EditorFeatures.resampleNearest(pixels, oldWidth, oldHeight, width, height));
    setStatus(`Canvas scaled to ${width} × ${height} with nearest-neighbor sampling.`);
  }
  function transformProjectCanvas(action) {
    const width = projectWidth();
    const height = projectHeight();
    if (action === "rotate") applyProjectCanvasTransform(height, width, pixels => EditorFeatures.rotateGrid(pixels, width, height));
    else applyProjectCanvasTransform(width, height, pixels => EditorFeatures.flipGrid(pixels, action === "flipH"));
    setStatus("Canvas transformed across every frame.");
  }
  function renderPaletteTools() {
    if (!paletteRemapSourceSelect || !paletteUsageOutput) return;
    const usage = EditorFeatures.paletteUsage(state);
    const selectedSource = paletteRemapSourceSelect.value;
    const selectedTarget = paletteRemapTargetSelect.value;
    [paletteRemapSourceSelect, paletteRemapTargetSelect].forEach(select => { select.innerHTML = ""; });
    activePreset().colors.forEach(value => {
      [paletteRemapSourceSelect, paletteRemapTargetSelect].forEach(select => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = `${value} · ${usage[value.toLowerCase()] || 0}`;
        select.appendChild(option);
      });
    });
    paletteRemapSourceSelect.value = activePreset().colors.includes(selectedSource) ? selectedSource : activePreset().colors[0] || "";
    paletteRemapTargetSelect.value = activePreset().colors.includes(selectedTarget) ? selectedTarget : activePreset().colors[1] || activePreset().colors[0] || "";
    const entries = Object.entries(usage);
    const total = entries.reduce((sum, entry) => sum + entry[1], 0);
    paletteUsageOutput.textContent = entries.length ? `${entries.length} used colors · ${total} painted pixels · top: ${entries.slice(0, 3).map(([value, count]) => `${value} ${count}`).join(", ")}` : "No color usage yet.";
  }
  function extractProjectPalette() {
    const colors = EditorFeatures.extractPalette(state, 256);
    if (!colors.length) return setStatus("No painted colors were found.");
    pushHistory();
    activePreset().colors = colors;
    color = colors[0];
    saveEditorPreferences();
    renderAll();
    setStatus(`${colors.length} project colors extracted.`);
  }
  function addPaletteRamp() {
    const ramp = EditorFeatures.colorRamp(color, paletteRampEndInput.value, paletteRampStepsInput.value);
    pushHistory();
    activePreset().colors = [...new Set([...activePreset().colors, ...ramp])].slice(0, 256);
    renderAll();
    setStatus(`${ramp.length}-color ramp added.`);
  }
  function sortActivePalette(mode) {
    pushHistory();
    activePreset().colors = EditorFeatures.sortPalette(activePreset().colors, mode);
    renderAll();
    setStatus(`Palette sorted by ${mode}.`);
  }
  function remapPaletteFrames() {
    const source = paletteRemapSourceSelect.value;
    const target = paletteRemapTargetSelect.value;
    pushHistory();
    const changed = EditorFeatures.remapProjectColor(state, source, target);
    if (!changed) { cancelPendingHistory(); return setStatus("No matching pixels were found."); }
    renderAll();
    setStatus(`${changed} pixels remapped across every frame.`);
  }
  function swapPaletteFrames() { photoshopWorkflowController.swapPaletteFrames(); } function applyPixelMatchingOperation(replace) { photoshopWorkflowController.matchingOperation(replace); }

  function applyThresholdOperation() { photoshopWorkflowController.threshold(); } function applyPosterizeOperation() { photoshopWorkflowController.posterize(); } function applyGradientMapOperation() { photoshopWorkflowController.gradientMap(); } function applyPaletteMapOperation() { photoshopWorkflowController.paletteMap(); } function offsetActiveLayer() { photoshopWorkflowController.offsetLayer(); }





  return {
    activeAnimationClip, renderAnimationControls, saveAnimationClip, createAnimationClip, deleteAnimationClip,
    applyAnimationRangeDuration, linkActiveCelToPrevious, unlinkActiveCel, mergeLayerDown, flattenFrameLayers,
    transformActiveLayer, adjustActiveLayerColor, desaturateActiveLayer, invertActiveLayerColors,
    cropProjectCanvas, trimProjectCanvas, resizeProjectSpace, applyCanvasScalePercent,
    applyCanvasScaleMultiplier, resampleProjectNearest, transformProjectCanvas, renderPaletteTools,
    extractProjectPalette, addPaletteRamp, sortActivePalette, remapPaletteFrames, swapPaletteFrames,
    applyPixelMatchingOperation, applyThresholdOperation, applyPosterizeOperation, applyGradientMapOperation,
    applyPaletteMapOperation, offsetActiveLayer
  };
})();
