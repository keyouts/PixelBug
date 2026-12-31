const {
  announcePrintLayer, printLayerWorkspaceSnapshot, restorePrintLayerWorkspace, pushPrintLayerHistory,
  undoPrintLayerEdit, redoPrintLayerEdit, armPrintLayerControlHistory, syncPrintLayerTransformControls,
  renderPrintLayerPanel, movePrintLayer, updatePrintLayerTransform, resetActivePrintLayer,
  transformActivePrintLayer, updatePrintLayerAppearance, updatePrintLayerBlend, togglePrintLayerFlip,
  resetActivePrintAppearance, setPrintPreviewTool, printLayerHandleAtClient, setPrintResizeCursor,
  scheduleLargePrintPreviewDraw, setLargePrintPreviewZoom, openLargePrintPreview, closeLargePrintPreview,
  schedulePrintPreview, setPrintMode, makeCutlineSVG, printCutlineAligned, exportCutlineSVG,
  exportCalibrationPNG, exportPrintPNG, loadPrintTemplate, clearPrintTemplate
} = (() => {
  // Module state
  let largePrintPreviewFrame = 0;
  let printFrame = null;

  // Layer controls
  function announcePrintLayer(message) {
    if (printLayerStatus) printLayerStatus.textContent = message;
  }
  function printLayerWorkspaceSnapshot() {
    const states = {};
    Object.entries(printLayerState).forEach(([id, state]) => { states[id] = PrintAppearance.create(state); });
    return { order: [...printLayerOrder], active: activePrintLayerId, imported: printImportedLayers.map(item => ({ ...item })), states };
  }
  function restorePrintLayerWorkspace(snapshot) {
    Object.keys(printLayerState).forEach(id => { if (!snapshot.states[id]) delete printLayerState[id]; });
    Object.entries(snapshot.states).forEach(([id, state]) => { printLayerState[id] = PrintAppearance.create(state); });
    printImportedLayers = snapshot.imported.map(item => ({ ...item })); printLayerOrder = [...snapshot.order];
    activePrintLayerId = printLayerPresent(snapshot.active) ? snapshot.active : "artwork";
    if (printShowArtInput) printShowArtInput.checked = !!printLayerState.artwork?.visible;
    if (printShowGuidesInput) printShowGuidesInput.checked = !!printLayerState.guides?.visible;
    if (printShowCutlineInput) printShowCutlineInput.checked = !!printLayerState.cutline?.visible;
    renderPrintLayerPanel(); schedulePrintPreview();
  }
  function pushPrintLayerHistory() { printLayerHistory.push(); }
  function undoPrintLayerEdit() { if (printLayerHistory.undo()) announcePrintLayer("Print layer change undone."); }
  function redoPrintLayerEdit() { if (printLayerHistory.redo()) announcePrintLayer("Print layer change redone."); }
  function armPrintLayerControlHistory() { printLayerHistory.arm(); }
  function commitPrintLayerControlHistory() { printLayerHistory.commit(); }
  function syncPrintLayerTransformControls() {
    const layerState = printLayerState[activePrintLayerId];
    const enabled = printLayerCanTransform(activePrintLayerId);
    if (printLayerTransformFieldset) printLayerTransformFieldset.disabled = !enabled;
    if (printLayerAppearanceFieldset) printLayerAppearanceFieldset.disabled = !enabled;
    if (!layerState) return;
    if (printLayerXInput) printLayerXInput.value = String(Math.round(Number(layerState.x) || 0));
    if (printLayerYInput) printLayerYInput.value = String(Math.round(Number(layerState.y) || 0));
    if (printLayerScaleInput) printLayerScaleInput.value = String(Math.round((Number(layerState.scale) || 1) * 100));
    if (printLayerRotationInput) printLayerRotationInput.value = String(Math.round(Number(layerState.rotation) || 0));
    if (printLayerOpacityInput) printLayerOpacityInput.value = String(Math.round((Number(layerState.opacity) || 0) * 100));
    const appearance = PrintAppearance.create(layerState);
    if (printLayerBlendSelect) printLayerBlendSelect.value = appearance.blendMode;
    if (printLayerBrightnessInput) printLayerBrightnessInput.value = String(Math.round(appearance.brightness * 100));
    if (printLayerContrastInput) printLayerContrastInput.value = String(Math.round(appearance.contrast * 100));
    if (printLayerSaturationInput) printLayerSaturationInput.value = String(Math.round(appearance.saturation * 100));
    if (printLayerHueInput) printLayerHueInput.value = String(Math.round(appearance.hue));
    if (printLayerGrayscaleInput) printLayerGrayscaleInput.value = String(Math.round(appearance.grayscale * 100));
    if (printLayerSepiaInput) printLayerSepiaInput.value = String(Math.round(appearance.sepia * 100));
    if (printLayerInvertInput) printLayerInvertInput.value = String(Math.round(appearance.invert * 100));
    printLayerFlipXBtn?.setAttribute("aria-pressed", String(appearance.flipX));
    printLayerFlipYBtn?.setAttribute("aria-pressed", String(appearance.flipY));
  }
  function printLayerMoveTarget(direction) {
    if (!printLayerCanTransform(activePrintLayerId)) return "";
    const movable = printLayerOrder.filter(id => printLayerCanTransform(id));
    const index = movable.indexOf(activePrintLayerId);
    const target = index + direction;
    return target >= 0 && target < movable.length ? movable[target] : "";
  }
  function renderPrintLayerPanel() {
    if (!printLayerList) return;
    if (!printLayerPresent(activePrintLayerId)) activePrintLayerId = "artwork";
    window.PixelBugPrintLayerPanel.render({document,list:printLayerList,ids:printLayerOrder.filter(printLayerPresent).slice().reverse(),active:activePrintLayerId,states:printLayerState,name:printLayerName,kind:printLayerKind,select:selectPrintLayer,toggle:togglePrintLayerVisibility});
    if (printLayerUpBtn) printLayerUpBtn.disabled = !printLayerMoveTarget(1);
    if (printLayerDownBtn) printLayerDownBtn.disabled = !printLayerMoveTarget(-1);
    if (printClearBaseLayersBtn) printClearBaseLayersBtn.disabled = printImportedLayers.length === 0;
    syncPrintLayerTransformControls();
  }
  function selectPrintLayer(id) {
    if (!printLayerPresent(id)) return;
    activePrintLayerId = id;
    setPrintResizeCursor(-1);
    renderPrintLayerPanel();
    scheduleLargePrintPreviewDraw();
    announcePrintLayer(`${printLayerName(id)} layer selected. ${printLayerKind(id)} layer.`);
  }
  function togglePrintLayerVisibility(id) {
    const layerState = printLayerState[id];
    if (!layerState) return;
    pushPrintLayerHistory();
    layerState.visible = !layerState.visible;
    if (id === "artwork" && printShowArtInput) printShowArtInput.checked = layerState.visible;
    if (id === "guides" && printShowGuidesInput) printShowGuidesInput.checked = layerState.visible;
    if (id === "cutline" && printShowCutlineInput) printShowCutlineInput.checked = layerState.visible;
    renderPrintLayerPanel();
    schedulePrintPreview();
    announcePrintLayer(`${printLayerName(id)} layer ${layerState.visible ? "shown" : "hidden"}.`);
  }
  function movePrintLayer(direction) {
    const targetId = printLayerMoveTarget(direction);
    if (!targetId) return;
    pushPrintLayerHistory();
    const currentIndex = printLayerOrder.indexOf(activePrintLayerId);
    const targetIndex = printLayerOrder.indexOf(targetId);
    [printLayerOrder[currentIndex], printLayerOrder[targetIndex]] = [printLayerOrder[targetIndex], printLayerOrder[currentIndex]];
    renderPrintLayerPanel();
    schedulePrintPreview();
    announcePrintLayer(`${printLayerName(activePrintLayerId)} moved ${direction > 0 ? "up" : "down"} in the layer stack.`);
  }
  function updatePrintLayerTransform() {
    if (!printLayerCanTransform(activePrintLayerId)) return;
    commitPrintLayerControlHistory();
    const layerState = printLayerState[activePrintLayerId];
    const x = Number(printLayerXInput?.value);
    const y = Number(printLayerYInput?.value);
    const scale = Number(printLayerScaleInput?.value);
    const rotation = Number(printLayerRotationInput?.value);
    const opacity = Number(printLayerOpacityInput?.value);
    if (Number.isFinite(x)) layerState.x = x;
    if (Number.isFinite(y)) layerState.y = y;
    if (Number.isFinite(scale)) layerState.scale = Math.max(0.1, Math.min(4, scale / 100));
    if (Number.isFinite(rotation)) layerState.rotation = Math.max(-180, Math.min(180, rotation));
    if (Number.isFinite(opacity)) layerState.opacity = Math.max(0, Math.min(1, opacity / 100));
    schedulePrintPreview();
  }
  function resetActivePrintLayer() {
    if (!printLayerCanTransform(activePrintLayerId)) return;
    pushPrintLayerHistory();
    resetPrintLayerTransform(activePrintLayerId);
    syncPrintLayerTransformControls();
    schedulePrintPreview();
    announcePrintLayer(`${printLayerName(activePrintLayerId)} transform reset.`);
  }
  function transformActivePrintLayer(action, delta = 0) {
    if (!printLayerCanTransform(activePrintLayerId)) return;
    const documentOut = largePrintPreviewDocument || makePrintLayerDocument(printSettings());
    const descriptor = documentOut?.layers?.[activePrintLayerId];
    if (!descriptor?.bounds) return;
    const layer = printLayerState[activePrintLayerId];
    const next = { ...layer };
    const { width, height } = documentOut;
    const name = printLayerName(activePrintLayerId);
    let message;
    if (action === "fit") {
      if (!PrintWorkspace.fit(next, descriptor.bounds, width, height)) return;
      message = `${name} fitted to the print canvas.`;
    } else if (action === "center") {
      if (!PrintWorkspace.center(next, descriptor.bounds, width, height)) return;
      message = `${name} centered on the print canvas.`;
    } else if (action === "rotate") {
      if (!PrintWorkspace.rotate(next, delta)) return;
      message = `${name} rotated ${delta < 0 ? "left" : "right"} 90 degrees.`;
    } else {
      if (!PrintWorkspace.align(next, descriptor.bounds, width, height, action)) return;
      message = `${name} aligned to the ${action} edge of the print canvas.`;
    }
    pushPrintLayerHistory();
    Object.assign(layer, next);
    syncPrintLayerTransformControls();
    schedulePrintPreview();
    announcePrintLayer(message);




  }
  function updatePrintLayerAppearance() {
    if (!printLayerCanTransform(activePrintLayerId)) return;
    commitPrintLayerControlHistory();
    const layerState = printLayerState[activePrintLayerId];
    layerState.blendMode = PrintAppearance.blendMode(printLayerBlendSelect?.value);
    layerState.brightness = Math.max(0, Math.min(2, Number(printLayerBrightnessInput?.value) / 100));
    layerState.contrast = Math.max(0, Math.min(2, Number(printLayerContrastInput?.value) / 100));
    layerState.saturation = Math.max(0, Math.min(3, Number(printLayerSaturationInput?.value) / 100));
    layerState.hue = Math.max(-180, Math.min(180, Number(printLayerHueInput?.value) || 0));
    layerState.grayscale = Math.max(0, Math.min(1, Number(printLayerGrayscaleInput?.value) / 100));
    layerState.sepia = Math.max(0, Math.min(1, Number(printLayerSepiaInput?.value) / 100));
    layerState.invert = Math.max(0, Math.min(1, Number(printLayerInvertInput?.value) / 100));
    schedulePrintPreview();
  }
  function updatePrintLayerBlend() {
    pushPrintLayerHistory();
    updatePrintLayerAppearance();
    const mode = PrintAppearance.blendMode(printLayerBlendSelect?.value);
    const label = printLayerBlendSelect?.selectedOptions?.[0]?.textContent || "Normal";
    const guidance = ["multiply", "darken"].includes(mode) ? " This compares with layers underneath; use Brightness below 100% to darken the image itself." : ["screen", "lighten"].includes(mode) ? " This compares with layers underneath and can become white against the paper background." : " Blend modes affect overlap with visible layers underneath.";
    announcePrintLayer(`${printLayerName(activePrintLayerId)} blend mode: ${label}.${guidance}`);
  }
  function togglePrintLayerFlip(axis) {
    if (!printLayerCanTransform(activePrintLayerId)) return;
    pushPrintLayerHistory();
    const key = axis === "y" ? "flipY" : "flipX";
    printLayerState[activePrintLayerId][key] = !printLayerState[activePrintLayerId][key];
    syncPrintLayerTransformControls();
    schedulePrintPreview();
    announcePrintLayer(`${printLayerName(activePrintLayerId)} ${key === "flipX" ? "horizontal" : "vertical"} flip ${printLayerState[activePrintLayerId][key] ? "on" : "off"}.`);
  }
  function resetActivePrintAppearance() {
    if (!printLayerCanTransform(activePrintLayerId)) return;
    pushPrintLayerHistory();
    PrintAppearance.reset(printLayerState[activePrintLayerId]);
    syncPrintLayerTransformControls();
    schedulePrintPreview();
    announcePrintLayer(`${printLayerName(activePrintLayerId)} appearance reset.`);
  }
  function setPrintPreviewTool(tool) {
    printPreviewTool = tool === "pan" ? "pan" : "move";
    printPreviewMoveToolBtn?.setAttribute("aria-pressed", String(printPreviewTool === "move"));
    printPreviewPanToolBtn?.setAttribute("aria-pressed", String(printPreviewTool === "pan"));
    largePrintPreviewCanvas?.classList.toggle("layer-move-mode", printPreviewTool === "move");
    setPrintResizeCursor(-1);
    announcePrintLayer(printPreviewTool === "move" ? "Move Layer tool active." : "Pan View tool active.");
  }
  function printLayerCorners(documentOut, id) { return PrintWorkspace.corners(documentOut?.layers?.[id]?.bounds, printLayerState[id]); }
  function printPreviewCanvasPoint(clientX, clientY) { return PrintWorkspace.canvasPoint(clientX, clientY, largePrintPreviewCanvas.getBoundingClientRect(), largePrintPreviewCanvas.width, largePrintPreviewCanvas.height); }
  function printLayerHandlePoints(documentOut, id) { return PrintWorkspace.handlePoints(printLayerCorners(documentOut, id), largePrintPreviewView, largePrintPreviewCanvas.width, largePrintPreviewCanvas.height); }
  function printLayerHandleAtClient(clientX, clientY) {
    if (printPreviewTool !== "move" || !largePrintPreviewView || !printLayerCanTransform(activePrintLayerId) || !printLayerState[activePrintLayerId]?.visible) return -1;
    const handles = printLayerHandlePoints(largePrintPreviewDocument, activePrintLayerId);
    if (handles.length !== 4) return -1;
    const rect = largePrintPreviewCanvas.getBoundingClientRect();
    return PrintWorkspace.handleAt(printPreviewCanvasPoint(clientX, clientY), handles, 12 * largePrintPreviewCanvas.width / Math.max(1, rect.width));
  }
  function setPrintResizeCursor(corner = -1) {
    largePrintPreviewCanvas.classList.toggle("resize-nwse", corner === 0 || corner === 2);
    largePrintPreviewCanvas.classList.toggle("resize-nesw", corner === 1 || corner === 3);
  }
  function drawPrintLayerSelection(documentOut) {
    if (!largePrintPreviewView || !printLayerCanTransform(activePrintLayerId) || !printLayerState[activePrintLayerId]?.visible) return;
    const corners = printLayerCorners(documentOut, activePrintLayerId);
    if (corners.length !== 4) return;
    const points = corners.map(point => ({
      x: largePrintPreviewView.x + point.x * largePrintPreviewView.scale,
      y: largePrintPreviewView.y + point.y * largePrintPreviewView.scale
    }));
    const handles = printLayerHandlePoints(documentOut, activePrintLayerId);
    largePrintPreviewCtx.save();
    largePrintPreviewCtx.strokeStyle = "#008cff";
    largePrintPreviewCtx.fillStyle = "#fff";
    largePrintPreviewCtx.lineWidth = 2;
    largePrintPreviewCtx.setLineDash([7, 5]);
    largePrintPreviewCtx.beginPath();
    largePrintPreviewCtx.moveTo(points[0].x, points[0].y);
    points.slice(1).forEach(point => largePrintPreviewCtx.lineTo(point.x, point.y));
    largePrintPreviewCtx.closePath();
    largePrintPreviewCtx.stroke();
    largePrintPreviewCtx.setLineDash([]);
    handles.forEach(point => {
      largePrintPreviewCtx.fillRect(point.x - 5, point.y - 5, 10, 10);
      largePrintPreviewCtx.strokeRect(point.x - 5, point.y - 5, 10, 10);
    });
    largePrintPreviewCtx.restore();
  }
  // Preview bounds
  function clampLargePrintPreviewPan(drawW, drawH) {
    const maxW = largePrintPreviewCanvas.width;
    const maxH = largePrintPreviewCanvas.height;
    const limitX = Math.max(0, (drawW - maxW) / 2);
    const limitY = Math.max(0, (drawH - maxH) / 2);
    printPreviewPanX = Math.max(-limitX, Math.min(limitX, printPreviewPanX));
    printPreviewPanY = Math.max(-limitY, Math.min(limitY, printPreviewPanY));
  }
  // Preview cache
  function ensureLargePrintPreviewCache() {
    if (!largePrintPreviewCache) {
      largePrintPreviewCache = getPrintCanvas(printSettings(), true);
      largePrintPreviewDocument = printCanvasCache?.document || null;
    }
    return largePrintPreviewCache;
  }
  // Preview render
  function drawLargePrintPreview() {
    if (openPrintPreviewBtn.disabled) return;
    const output = ensureLargePrintPreviewCache();
    const settings = printSettings();
    const maxW = largePrintPreviewCanvas.width;
    const maxH = largePrintPreviewCanvas.height;
    const fitScale = Math.min(maxW / output.width, maxH / output.height);
    const scale = fitScale * printPreviewZoom;
    const drawW = Math.max(1, Math.round(output.width * scale));
    const drawH = Math.max(1, Math.round(output.height * scale));
    clampLargePrintPreviewPan(drawW, drawH);
    const x = Math.floor((maxW - drawW) / 2 + printPreviewPanX);
    const y = Math.floor((maxH - drawH) / 2 + printPreviewPanY);
    largePrintPreviewCtx.imageSmoothingEnabled = false;
    largePrintPreviewCtx.fillStyle = canvasBackgroundColor();
    largePrintPreviewCtx.fillRect(0, 0, maxW, maxH);
    largePrintPreviewCtx.drawImage(output, x, y, drawW, drawH);
    if (settings.showCutline && printLayerState.cutline.visible && largePrintPreviewDocument?.cutline) largePrintPreviewCtx.drawImage(largePrintPreviewDocument.cutline, x, y, drawW, drawH);
    largePrintPreviewView = { x, y, scale: drawW / output.width, drawW, drawH, outputWidth: output.width, outputHeight: output.height };
    if (settings.showGuides && printLayerState.guides.visible) {
      largePrintPreviewCtx.save();
      largePrintPreviewCtx.translate(x, y);
      drawPrintGuides({ width: drawW, height: drawH }, settings, drawW / output.width, drawH / output.height, largePrintPreviewCtx);
      largePrintPreviewCtx.restore();
    }
    drawPrintLayerSelection(largePrintPreviewDocument);
    syncPrintPreviewZoomControl();
  }
  // Preview frame
  function scheduleLargePrintPreviewDraw() {
    cancelAnimationFrame(largePrintPreviewFrame);
    largePrintPreviewFrame = requestAnimationFrame(drawLargePrintPreview);
  }
  // Preview zoom
  function setLargePrintPreviewZoom(value, keepPan = false) {
    printPreviewZoom = Math.max(0.25, Math.min(8, value));
    if (!keepPan && printPreviewZoom <= 1) {
      printPreviewPanX = 0;
      printPreviewPanY = 0;
    }
    syncPrintPreviewZoomControl();
    scheduleLargePrintPreviewDraw();
  }
  // Preview open
  function openLargePrintPreview() {
    printPreviewZoom = 1;
    printPreviewPanX = 0;
    printPreviewPanY = 0;
    if (!largePrintPreviewCache) drawPrintPreview();
    if (!largePrintPreviewCache) return;
    printPreviewOverlay.hidden = false;
    renderPrintLayerPanel();
    printLayerHistory.sync();
    setPrintPreviewTool(printPreviewTool);
    drawLargePrintPreview();
    openPrintPreviewBtn.setAttribute("aria-expanded", "true");
    closePrintPreviewBtn.focus();
  }
  function closeLargePrintPreview() {
    printPreviewInteraction.cancel();
    printPreviewOverlay.hidden = true;
    openPrintPreviewBtn.setAttribute("aria-expanded", "false");
    openPrintPreviewBtn.focus();
  }
  function schedulePrintPreview() {
    largePrintPreviewCache = null;
    largePrintPreviewDocument = null;
    cancelAnimationFrame(printFrame);
    printFrame = requestAnimationFrame(() => {
      drawPrintPreview();
      if (!printPreviewOverlay.hidden) scheduleLargePrintPreviewDraw();
    });
  }
  function setPrintMode(enabled) {
    if (enabled) modeWorkflowController.beforeEnter("print");
    printMode = enabled;
    document.body.classList.toggle("print-mode", enabled);
    syncTouchLayout();
    syncRearrangeAvailability();
    printPanel.hidden = !enabled;
    printModeBtn.setAttribute("aria-pressed", String(enabled));
    printModeBtn.textContent = enabled ? "Base Mode" : "Print Mode";
    if (enabled) {
      drawPrintPreview();
      setStatus("Print Mode ready.");
    } else {
      setStatus("Base Mode ready.");
    }
  }
  function makeCutlineSVG(settings) {
    if (settings.mode === "stamp-washi") return window.PixelBugPrintStampGeometry.makeStampWashiCutlineSVG(settings);
    if (settings.mode === "tray") return window.PixelBugPrintProductLayouts.svg(settings, window.PixelBugPrintStationery);
    return window.PixelBugPrintContours.svg(compositedFrameCanvas(state.activeFrame), printSources(settings));
  }
  function printCutlineAligned(settings) {
    const art = printLayerState.artwork;
    return !printImportedLayers.length && !["x","y","rotation"].some(key => Number(art[key])) && art.scale === 1 && !art.flipX && !art.flipY && art.visible && art.opacity > 0 && settings.showArt;
  }
  async function exportCutlineSVG() {
    const settings = printSettings();
    if (["sticker", "tray"].includes(settings.mode) && printTemplateImage && settings.templateSize && !printUsesSheet(settings)) throw new Error("Turn off template canvas sizing before exporting a matching cutline.");
    if (["sticker", "tray"].includes(settings.mode) && !printCutlineAligned(settings)) throw new Error("Reset the artwork transform, show artwork and remove imported print layers before exporting matching cutlines.");
    const svg = makeCutlineSVG(settings);
    const isStampWashi = settings.mode === "stamp-washi";
    const filename = isStampWashi ? "pixel-bug-stamp-washi-cutline.svg" : settings.mode === "tray" ? "pixel-bug-tray-dieline.svg" : "pixel-bug-sticker-cutline.svg";
    const res = await window.pixelBug.saveFile({ title: isStampWashi ? "Export Stamp Washi Cutline" : settings.mode === "tray" ? "Export Tray Dieline" : "Export Sticker Cutline", defaultPath: filename, filters: [{ name: "SVG Cutline", extensions: ["svg"] }], data: svg, encoding: "utf8" });
    setStatus(res.ok ? `Saved ${filename}.` : "Save cancelled.");
  }
  async function exportCalibrationPNG() {
    const settings = printSettings();
    const output = makeCalibrationCanvas(settings);
    const printPng = addPngDpiMetadata(dataUrlBase64(output.toDataURL("image/png")), settings.dpi);
    await saveBase64("Export Calibration PNG", "pixel-bug-calibration-page.png", "PNG Image", "png", printPng);
  }
  async function exportPrintPNG() {
    const settings = { ...printSettings(), showGuides: false, showCutline: false };
    const output = makePrintCanvas(settings, false);
    const filename = settings.mode === "washi" || settings.mode === "stamp-washi" ? "pixel-bug-washi-print.png" : settings.mode === "sticker" ? "pixel-bug-sticker-sheet.png" : settings.mode === "memo" ? "pixel-bug-memo-pad.png" : (window.PixelBugPrintStationery.isStationery(settings.mode) || window.PixelBugPrintProductLayouts.isProduct(settings.mode)) ? `pixel-bug-${settings.mode}.png` : "pixel-bug-print.png";
    const printPng = addPngDpiMetadata(dataUrlBase64(output.toDataURL("image/png")), settings.dpi);
    await saveBase64("Export Print PNG", filename, "PNG Image", "png", printPng);
    setStatus(`Exported ${output.width}×${output.height}px at ${settings.dpi} DPI (${(output.width/settings.dpi).toFixed(2)}×${(output.height/settings.dpi).toFixed(2)} in).`);
  }
  async function loadPrintTemplate(file) {
    if (!file) return;
    const loadId = ++printTemplateLoadId;
    printTemplateImage = null;
    printTemplateFileName = "";
    if (activePrintLayerId === "template") activePrintLayerId = "artwork";
    renderPrintLayerPanel();
    if (printTemplateName) printTemplateName.textContent = `Loading ${file.name}…`;
    schedulePrintPreview();
    setStatus("Loading print template.");
    try {
      const template = await window.PixelBugPrintTemplate.load(file, { document, Image, ImageData, URL, decodePsd: data => window.pixelBug.decodePsdTemplate(data), checkSize: window.PixelBugPrintStationery.checkSize });
      if (loadId !== printTemplateLoadId) return;
      window.PixelBugPrintStationery.checkSize(template.naturalWidth || template.width, template.naturalHeight || template.height);
      printTemplateImage = template;
      printTemplateFileName = file.name;
      printLayerState.template.visible = true;
      resetPrintLayerTransform("template");
      defaultPrintLayerOrder();
      renderPrintLayerPanel();
      if (printTemplateName) printTemplateName.textContent = `${file.name} loaded at ${template.naturalWidth || template.width}×${template.naturalHeight || template.height}px.`;
      schedulePrintPreview();
      setStatus("Print template loaded.");
    } catch (error) {
      if (loadId !== printTemplateLoadId) return;
      if (printTemplateInput) printTemplateInput.value = "";
      if (printTemplateName) printTemplateName.textContent = `${file.name} could not be loaded.`;
      renderPrintLayerPanel();
      schedulePrintPreview();
      setStatus(error?.message || "Print template could not be loaded.");
    }
  }
  function clearPrintTemplate() {
    printTemplateLoadId++;
    printTemplateImage = null;
    printTemplateFileName = "";
    resetPrintLayerTransform("template");
    if (activePrintLayerId === "template") activePrintLayerId = "artwork";
    defaultPrintLayerOrder();
    renderPrintLayerPanel();
    if (printTemplateInput) printTemplateInput.value = "";
    if (printTemplateName) printTemplateName.textContent = "No template uploaded.";
    schedulePrintPreview();
    setStatus("Print template cleared.");
  }

  return {
    announcePrintLayer, printLayerWorkspaceSnapshot, restorePrintLayerWorkspace, pushPrintLayerHistory,
    undoPrintLayerEdit, redoPrintLayerEdit, armPrintLayerControlHistory, syncPrintLayerTransformControls,
    renderPrintLayerPanel, movePrintLayer, updatePrintLayerTransform, resetActivePrintLayer,
    transformActivePrintLayer, updatePrintLayerAppearance, updatePrintLayerBlend, togglePrintLayerFlip,
    resetActivePrintAppearance, setPrintPreviewTool, printLayerHandleAtClient, setPrintResizeCursor,
    scheduleLargePrintPreviewDraw, setLargePrintPreviewZoom, openLargePrintPreview, closeLargePrintPreview,
    schedulePrintPreview, setPrintMode, makeCutlineSVG, printCutlineAligned, exportCutlineSVG,
    exportCalibrationPNG, exportPrintPNG, loadPrintTemplate, clearPrintTemplate
  };
})();
