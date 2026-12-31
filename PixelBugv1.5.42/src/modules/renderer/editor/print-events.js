const bindPrintEvents = () => {
  printModeBtn.onclick = () => setPrintMode(!printMode);
  playModeBtn.onclick = () => setPlayModeScreen(!playModeScreen);
  openPrintPreviewBtn.setAttribute("aria-expanded", "false");
  openPrintPreviewBtn.onclick = openLargePrintPreview;
  closePrintPreviewBtn.onclick = closeLargePrintPreview;
  printPreviewOverlay.addEventListener("click", e => { if (e.target === printPreviewOverlay) closeLargePrintPreview(); });
  if (printPreviewZoomInput) printPreviewZoomInput.oninput = e => setLargePrintPreviewZoom(Number(e.target.value) / 100, true);
  if (printPreviewZoomInBtn) printPreviewZoomInBtn.onclick = () => setLargePrintPreviewZoom(printPreviewZoom + 0.25, true);
  if (printPreviewZoomOutBtn) printPreviewZoomOutBtn.onclick = () => setLargePrintPreviewZoom(printPreviewZoom - 0.25, true);
  if (printPreviewZoomResetBtn) printPreviewZoomResetBtn.onclick = () => { printPreviewPanX = 0; printPreviewPanY = 0; setLargePrintPreviewZoom(1); };
  if (printPreviewMoveToolBtn) printPreviewMoveToolBtn.onclick = () => setPrintPreviewTool("move");
  if (printPreviewPanToolBtn) printPreviewPanToolBtn.onclick = () => setPrintPreviewTool("pan");
  if (printLayerUndoBtn) printLayerUndoBtn.onclick = undoPrintLayerEdit;
  if (printLayerRedoBtn) printLayerRedoBtn.onclick = redoPrintLayerEdit;
  if (printLayerUpBtn) printLayerUpBtn.onclick = () => movePrintLayer(1);
  if (printLayerDownBtn) printLayerDownBtn.onclick = () => movePrintLayer(-1);
  if (printImportBaseLayersBtn) printImportBaseLayersBtn.onclick = importBasePrintLayers;
  if (printClearBaseLayersBtn) printClearBaseLayersBtn.onclick = clearBasePrintLayers;
  if (printLayerCenterBtn) printLayerCenterBtn.onclick = () => transformActivePrintLayer("center");
  document.querySelectorAll("[data-align-edge]").forEach(button => {
    button.onclick = () => transformActivePrintLayer(button.dataset.alignEdge);
  });
  if (printLayerFitBtn) printLayerFitBtn.onclick = () => transformActivePrintLayer("fit");
  if (printLayerRotateLeftBtn) printLayerRotateLeftBtn.onclick = () => transformActivePrintLayer("rotate", -90);
  if (printLayerRotateRightBtn) printLayerRotateRightBtn.onclick = () => transformActivePrintLayer("rotate", 90);
  if (printLayerResetBtn) printLayerResetBtn.onclick = resetActivePrintLayer;
  if (printLayerResetAppearanceBtn) printLayerResetAppearanceBtn.onclick = resetActivePrintAppearance;
  if (printLayerFlipXBtn) printLayerFlipXBtn.onclick = () => togglePrintLayerFlip("x");
  if (printLayerFlipYBtn) printLayerFlipYBtn.onclick = () => togglePrintLayerFlip("y");
  const printTransformInputs = [printLayerXInput, printLayerYInput, printLayerScaleInput, printLayerRotationInput, printLayerOpacityInput].filter(Boolean);
  const printAppearanceInputs = [printLayerBrightnessInput, printLayerContrastInput, printLayerSaturationInput, printLayerHueInput, printLayerGrayscaleInput, printLayerSepiaInput, printLayerInvertInput].filter(Boolean);
  printTransformInputs.forEach(input => { input.onfocus = armPrintLayerControlHistory; input.onblur = () => printLayerHistory.clearBaseline(); input.oninput = updatePrintLayerTransform; });
  printAppearanceInputs.forEach(input => { input.onfocus = armPrintLayerControlHistory; input.onblur = () => printLayerHistory.clearBaseline(); input.oninput = updatePrintLayerAppearance; });
  if (printLayerBlendSelect) printLayerBlendSelect.onchange = updatePrintLayerBlend;
  const printPreviewInteraction = window.PixelBugPrintPreviewInteraction.create({
    canvas: largePrintPreviewCanvas, window, workspace: PrintWorkspace,
    getZoom: () => printPreviewZoom, setZoom: setLargePrintPreviewZoom,
    getPan: () => ({x:printPreviewPanX,y:printPreviewPanY}), setPan: (x,y) => {printPreviewPanX=x;printPreviewPanY=y;},
    getTool: () => printPreviewTool, getView: () => largePrintPreviewView,
    getLayer: () => ({id:activePrintLayerId,state:printLayerState[activePrintLayerId],bounds:largePrintPreviewDocument?.layers?.[activePrintLayerId]?.bounds,editable:printLayerCanTransform(activePrintLayerId),name:printLayerName(activePrintLayerId)}),
    handleAt: printLayerHandleAtClient, setCursor: setPrintResizeCursor, history: pushPrintLayerHistory,
    redrawView: scheduleLargePrintPreviewDraw, redrawLayer: () => {syncPrintLayerTransformControls();schedulePrintPreview();}, announce: announcePrintLayer
  });
  exportPrintBtn.onclick = () => runExportAction(exportPrintPNG, "Print PNG Export");
  exportCutlineBtn.onclick = () => runExportAction(exportCutlineSVG, "Cutline SVG Export");
  if (exportCalibrationBtn) exportCalibrationBtn.onclick = () => runExportAction(exportCalibrationPNG, "Calibration Export");
  printTemplateInput.onchange = e => loadPrintTemplate(e.target.files?.[0]);
  printTemplateSizeInput.onchange = schedulePrintPreview;
  printTemplatePlacementSelect.onchange = () => { defaultPrintLayerOrder(); renderPrintLayerPanel(); schedulePrintPreview(); };
  clearPrintTemplateBtn.onclick = clearPrintTemplate;





  [printDpiInput, printWidthInput, printBleedInput, printSafeInput, printPageWidthInput, printPageHeightInput, printPageMarginInput, printStripWidthInput, printStripHeightInput, printStampCurlSpacingInput, printStampCurlDepthInput, printStampEdgeDifferenceInput, printStampTeethInput, printStampRoundnessInput, printStickerColsInput, printStickerRowsInput, printStickerGapInput, printMemoHeightInput].filter(Boolean).forEach(input => input.oninput = () => { updateStampPerforationLabels(); updatePrintFields(); schedulePrintPreview(); });
  [printPageSizeSelect, printResampleModeSelect].filter(Boolean).forEach(input => input.onchange = () => { updatePrintFields(); schedulePrintPreview(); });
  [printShowArtInput, printShowGuidesInput, printShowCutlineInput].filter(Boolean).forEach(input => input.onchange = () => {
    if (input === printShowArtInput) printLayerState.artwork.visible = input.checked;
    if (input === printShowGuidesInput) printLayerState.guides.visible = input.checked;
    if (input === printShowCutlineInput) printLayerState.cutline.visible = input.checked;
    updatePrintFields();
    renderPrintLayerPanel();
    schedulePrintPreview();
  });
  if (printStampMirrorVerticalInput) printStampMirrorVerticalInput.onchange = schedulePrintPreview;
  updateStampPerforationLabels();
  ["#print-pattern-style", "#print-pattern-cols", "#print-pattern-rows", "#print-sticker-cutline", "#print-sticker-frames", "#print-sticker-finish", "#print-product-width", "#print-product-depth", "#print-product-height", "#print-mini-scale", "#print-mini-width", "#print-mini-height"].forEach(id => $(id).addEventListener("change", schedulePrintPreview));
  printRepeatSelect.onchange = () => { updatePrintFields(); renderPrintLayerPanel(); schedulePrintPreview(); };
  window.PixelBugPrintCollections.create({ document, storage: { getItem: key => localStorage.getItem(key), setItem: (key, value) => localStorage.setItem(key, value) }, onApply: () => { updateStampPerforationLabels(); updatePrintFields(); renderPrintLayerPanel(); schedulePrintPreview(); }, announce: message => { $("#print-collection-status").textContent = message; setStatus(message); } });
  defaultPrintLayerOrder();
  setPrintPreviewTool("move");
  return printPreviewInteraction;
};
