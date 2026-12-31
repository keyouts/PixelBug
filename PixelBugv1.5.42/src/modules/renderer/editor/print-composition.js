const {
  printSettings, printLayerCanTransform, printLayerName, printLayerKind, printLayerPresent,
  defaultPrintLayerOrder, resetPrintLayerTransform, removeImportedPrintLayers, importBasePrintLayers,
  clearBasePrintLayers, printSources, makePrintLayerDocument, renderPrintLayerDocument, makePrintCanvas,
  drawPrintGuides, updatePrintFields, getPrintCanvas, drawPrintPreview, syncPrintPreviewZoomControl
} = (() => {
  // Module state
  let printImportSerial = 0;
  let printPreviewInfoCache = "";

  function printSettings() { return PrintSettings.printSettings($); }
  // Print layers
  function printImportedLayer(id) {
    return printImportedLayers.find(item => item.id === id) || null;
  }
  function printLayerCanTransform(id) {
    return id === "artwork" || (id === "template" && !!printTemplateImage) || !!printImportedLayer(id);
  }
  function printLayerName(id) {
    const imported = printImportedLayer(id);
    if (imported) return imported.name;
    if (id === "background") return "Background";
    if (id === "template") return printTemplateImage ? (printTemplatePlacementSelect?.value === "guide" ? "Template Guide" : "Template") : "Template";
    if (id === "artwork") return "Artwork";
    if (id === "guides") return "Guides";
    if (id === "cutline") return "Cutline";
    return id;
  }
  function printLayerKind(id) {
    if (printImportedLayer(id)) return "Base Image";
    if (printLayerCanTransform(id)) return "Editable";
    if (id === "template" && !printTemplateImage) return "Empty";
    return "Locked";
  }
  function printLayerPresent(id) {
    if (printImportedLayer(id)) return true;
    if (!["background", "template", "artwork", "guides", "cutline"].includes(id)) return false;
    if (id === "template") return !!printTemplateImage;
    if (id === "cutline") return ["sticker", "stamp-washi", "tray"].includes(printRepeatSelect?.value);
    return true;
  }
  function printLayerStateSignature() {
    const stateOut = {};
    Object.entries(printLayerState).forEach(([id, layerState]) => {
      stateOut[id] = {
        visible: !!layerState.visible,
        x: Number(layerState.x) || 0,
        y: Number(layerState.y) || 0,
        scale: Number(layerState.scale) || 1,
        rotation: Number(layerState.rotation) || 0,
        opacity: Number(layerState.opacity) || 0,
        ...PrintAppearance.signature(layerState)
      };
    });
    const imported = printImportedLayers.map(item => ({ id: item.id, name: item.name, frame: item.frameIndex, source: item.sourceIndex, blendMode: item.blendMode }));
    return JSON.stringify({ order: printLayerOrder, state: stateOut, imported });
  }
  function defaultPrintLayerOrder() {
    const templateFirst = (printTemplatePlacementSelect?.value || "guide") === "behind";
    const importedIds = printImportedLayers.map(item => item.id);
    const content = [...importedIds, "artwork"];
    printLayerOrder = templateFirst
      ? ["background", "template", ...content, "guides", "cutline"]
      : ["background", ...content, "template", "guides", "cutline"];
  }
  function resetPrintLayerTransform(id) {
    const layerState = printLayerState[id];
    if (!layerState) return;
    layerState.x = 0;
    layerState.y = 0;
    layerState.scale = 1;
    layerState.rotation = 0;
    layerState.opacity = 1;
  }
  function basePrintLayerCanvas(projectLayer) {
    const output = document.createElement("canvas");
    output.width = projectWidth();
    output.height = projectHeight();
    const out = output.getContext("2d", { alpha: true });
    out.imageSmoothingEnabled = false;
    out.clearRect(0, 0, output.width, output.height);
    drawPixelGrid(layerPlayablePixels(projectLayer), 1, out);
    return output;
  }
  function importedPrintProjectLayer(item) {
    const sourceFrame = state.frames[item.frameIndex];
    const sourceLayers = Array.isArray(sourceFrame?.layers) ? sourceFrame.layers : [];
    const directIndex = sourceLayers.indexOf(item.sourceLayer);
    if (directIndex >= 0) {
      item.sourceIndex = directIndex;
      return item.sourceLayer;
    }
    const expectedName = String(item.sourceName || item.name || "");
    const indexedLayer = sourceLayers[item.sourceIndex];
    if (indexedLayer && (!expectedName || String(indexedLayer.name || "") === expectedName)) {
      item.sourceLayer = indexedLayer;
      return indexedLayer;
    }
    const matches = expectedName ? sourceLayers.filter(projectLayer => String(projectLayer?.name || "") === expectedName) : [];
    if (matches.length !== 1) return null;
    item.sourceLayer = matches[0];
    item.sourceIndex = sourceLayers.indexOf(matches[0]);
    return matches[0];
  }
  function syncImportedPrintLayerSource(item) {
    const priorSourceLayer = item.sourceLayer;
    const projectLayer = importedPrintProjectLayer(item);
    if (!projectLayer) return false;
    const sourcePixels = layerPlayablePixels(projectLayer);
    const width = projectWidth();
    const height = projectHeight();
    const changed = priorSourceLayer !== projectLayer || item.sourcePixels !== sourcePixels || item.sourceRevision !== artworkCacheStamp || item.sourceWidth !== width || item.sourceHeight !== height;
    item.name = String(projectLayer.name || item.name || `Base Layer ${item.sourceIndex + 1}`);
    item.sourceName = item.name;
    item.blendMode = normalizeBlendMode(projectLayer.blendMode);
    if (!changed) return false;
    item.source = basePrintLayerCanvas(projectLayer);
    item.sourceLayer = projectLayer;
    item.sourcePixels = sourcePixels;
    item.sourceRevision = artworkCacheStamp;
    item.sourceWidth = width;
    item.sourceHeight = height;
    return true;
  }
  function syncImportedPrintLayerSources() {
    let changed = false;
    printImportedLayers.forEach(item => { if (syncImportedPrintLayerSource(item)) changed = true; });
    return changed;
  }
  function removeImportedPrintLayers(restoreArtwork = false) {
    printImportedLayers.forEach(item => delete printLayerState[item.id]);
    printImportedLayers = [];
    if (restoreArtwork) {
      printLayerState.artwork.visible = true;
      if (printShowArtInput) printShowArtInput.checked = true;
    }
    if (printClearBaseLayersBtn) printClearBaseLayersBtn.disabled = true;
    defaultPrintLayerOrder();
    if (!printLayerPresent(activePrintLayerId)) activePrintLayerId = "artwork";
  }
  function importBasePrintLayers() {
    pushPrintLayerHistory();
    const baseLayers = Array.isArray(frame()?.layers) ? frame().layers : [];
    if (!baseLayers.length) {
      announcePrintLayer("No Base View layers are available to import.");
      return;
    }
    removeImportedPrintLayers(false);
    const batch = ++printImportSerial;
    printImportedLayers = baseLayers.map((projectLayer, index) => {
      const id = `base-${batch}-${index}`;
      printLayerState[id] = PrintAppearance.create({
        visible: projectLayer.visible !== false,
        opacity: Math.max(0, Math.min(1, Number(projectLayer.opacity ?? 1))),
        blendMode: normalizeBlendMode(projectLayer.blendMode)
      });
      const sourcePixels = layerPlayablePixels(projectLayer);
      const name = String(projectLayer.name || `Base Layer ${index + 1}`);
      return {
        id,
        name,
        sourceName: name,
        source: basePrintLayerCanvas(projectLayer),
        sourceLayer: projectLayer,
        sourcePixels,
        sourceRevision: artworkCacheStamp,
        sourceWidth: projectWidth(),
        sourceHeight: projectHeight(),
        sourceIndex: index,
        frameIndex: state.activeFrame,
        blendMode: normalizeBlendMode(projectLayer.blendMode)
      };
    });
    printLayerState.artwork.visible = false;
    if (printShowArtInput) printShowArtInput.checked = false;
    defaultPrintLayerOrder();
    activePrintLayerId = printImportedLayers[printImportedLayers.length - 1]?.id || "artwork";
    if (printClearBaseLayersBtn) printClearBaseLayersBtn.disabled = false;
    renderPrintLayerPanel();
    schedulePrintPreview();
    announcePrintLayer(`${printImportedLayers.length} Base View layer${printImportedLayers.length === 1 ? "" : "s"} imported as separate images.`);
  }
  function clearBasePrintLayers() {
    const count = printImportedLayers.length;
    if (!count) return;
    pushPrintLayerHistory();
    removeImportedPrintLayers(true);
    activePrintLayerId = "artwork";
    renderPrintLayerPanel();
    schedulePrintPreview();
    announcePrintLayer(`${count} imported Base View layer${count === 1 ? "" : "s"} removed.`);
  }
  function printSources(settings) {
    if (settings.mode !== "sticker" || !String(settings.stickerFrames || "").trim()) return settings;
    const frames = window.PixelBugPrintProductLayouts.frameAssignments(settings.stickerFrames, settings.stickerCols * settings.stickerRows, state.frames.length, state.activeFrame);
    return { ...settings, stickerSources: frames.map(index => compositedFrameCanvas(index)) };
  }
  function makePrintLayerDocument(settings) {
    syncImportedPrintLayerSources();
    return printDocument.makePrintLayerDocument(printSources(settings), compositedFrameCanvas(state.activeFrame), printTemplateImage, printImportedLayers);
  }
  function renderPrintLayerDocument(documentOut, includeGuide = false) {
    return printLayerCompositor.renderPrintLayerDocument(documentOut, includeGuide, printLayerOrder, printLayerState);
  }
  function makePrintCanvas(settings, includeGuide = false) {
    return renderPrintLayerDocument(makePrintLayerDocument(settings), includeGuide);
  }
  function drawPrintGuides(previewCanvas, settings, scaleX, scaleY, targetCtx = printPreviewCtx) {
    const bleed = settings.bleed * settings.dpi;
    const safe = settings.safe * settings.dpi;
    const ctxTarget = targetCtx;
    ctxTarget.save();
    ctxTarget.setLineDash([7, 5]);
    ctxTarget.lineWidth = 2;
    ctxTarget.strokeStyle = "#000";
    if (settings.mode === "washi") {
      ctxTarget.strokeRect(1, 1, previewCanvas.width - 2, previewCanvas.height - 2);
    } else if (!["sticker", "stamp-washi", "tray", "mini-wallpaper", "mini-rug"].includes(settings.mode)) {
      ctxTarget.strokeRect(bleed * scaleX, bleed * scaleY, previewCanvas.width - bleed * 2 * scaleX, previewCanvas.height - bleed * 2 * scaleY);
      ctxTarget.setLineDash([3, 4]);
      ctxTarget.strokeRect((bleed + safe) * scaleX, (bleed + safe) * scaleY, previewCanvas.width - (bleed + safe) * 2 * scaleX, previewCanvas.height - (bleed + safe) * 2 * scaleY);
    }
    if (settings.mode === "tray" && !(printTemplateImage && settings.templateSize && !printUsesSheet(settings))) {
      ctxTarget.strokeStyle = "#0055cc";
      const size = window.PixelBugPrintProductLayouts.dimensions(settings);
      const placements = printUsesSheet(settings) ? window.PixelBugPrintStationery.sheetPlacements(size.width,size.height,settings) : [{x:0,y:0}];
      for (const point of placements) window.PixelBugPrintProductLayouts.drawTray(ctxTarget,settings,true,scaleX,scaleY,point);
    }
    if (settings.mode === "topper" && !(printTemplateImage && settings.templateSize && !printUsesSheet(settings))) {
      ctxTarget.strokeStyle = "#555";
      ctxTarget.setLineDash([7, 5]);
      ctxTarget.beginPath();
      const stationery = window.PixelBugPrintStationery;
      const size = stationery.dimensions(settings);
      const placements = printUsesSheet(settings) ? stationery.sheetPlacements(size.width, size.height, settings) : [{ x: 0, y: 0 }];
      for (const point of placements) {
        ctxTarget.moveTo((point.x + bleed) * scaleX, (point.y + size.height / 2) * scaleY);
        ctxTarget.lineTo((point.x + size.width - bleed) * scaleX, (point.y + size.height / 2) * scaleY);
      }
      ctxTarget.stroke();
    }
    ctxTarget.restore();
  }
  function updatePrintFields() { PrintSettings.updatePrintFields($, window.PixelBugPrintStationery); }
  function printCacheKey(settings, includeGuide = true) {
    return JSON.stringify({ settings, includeGuide, frame: state.activeFrame, signature: activeFrameSignature(state.activeFrame), artworkCacheStamp, template: printTemplateFileName, templateLoadId: printTemplateLoadId, layers: printLayerStateSignature() });
  }
  function getPrintCanvas(settings, includeGuide = true) {
    syncImportedPrintLayerSources();
    const key = printCacheKey(settings, includeGuide);
    if (printCanvasCache && printCanvasCache.key === key) return printCanvasCache.canvas;
    const documentOut = makePrintLayerDocument(settings);
    const canvasOut = renderPrintLayerDocument(documentOut, includeGuide);
    printCanvasCache = { key, canvas: canvasOut, document: documentOut };
    return canvasOut;
  }
  function drawPrintPreview() {
    updatePrintFields();
    const settings = printSettings();
    let output;
    try { output = getPrintCanvas(settings, true); }
    catch (error) {
      largePrintPreviewCache = null;
      largePrintPreviewDocument = null;
      printCanvasCache = null;
      printPreviewCtx.clearRect(0, 0, printPreviewCanvas.width, printPreviewCanvas.height);
      largePrintPreviewCtx.clearRect(0, 0, largePrintPreviewCanvas.width, largePrintPreviewCanvas.height);
      printPreviewInfoCache = error instanceof RangeError || error?.name === "PrintInputError" ? error.message : "Print preview unavailable. Reduce DPI, artwork size or sheet dimensions.";
      printInfo.textContent = printPreviewInfoCache;
      exportPrintBtn.disabled = exportCutlineBtn.disabled = openPrintPreviewBtn.disabled = true;
      return;
    }
    exportPrintBtn.disabled = exportCutlineBtn.disabled = openPrintPreviewBtn.disabled = false;
    largePrintPreviewCache = output;
    largePrintPreviewDocument = printCanvasCache?.document || null;
    const maxW = printPreviewCanvas.width;
    const maxH = printPreviewCanvas.height;
    const scale = Math.min(maxW / output.width, maxH / output.height);
    const drawW = Math.max(1, Math.round(output.width * scale));
    const drawH = Math.max(1, Math.round(output.height * scale));
    const x = Math.floor((maxW - drawW) / 2);
    const y = Math.floor((maxH - drawH) / 2);
    printPreviewCtx.imageSmoothingEnabled = false;
    printPreviewCtx.fillStyle = canvasBackgroundColor();
    printPreviewCtx.fillRect(0, 0, maxW, maxH);
    printPreviewCtx.drawImage(output, x, y, drawW, drawH);
    if (settings.showCutline && printLayerState.cutline.visible && largePrintPreviewDocument?.cutline) printPreviewCtx.drawImage(largePrintPreviewDocument.cutline, x, y, drawW, drawH);
    printPreviewCtx.save();
    printPreviewCtx.translate(x, y);
    if (settings.showGuides && printLayerState.guides.visible) drawPrintGuides({ width: drawW, height: drawH }, settings, drawW / output.width, drawH / output.height);
    printPreviewCtx.restore();
    const widthIn = output.width / settings.dpi;
    const heightIn = output.height / settings.dpi;
    const warnings = printWarnings(settings, output, compositedFrameCanvas(state.activeFrame));
    if (output.dataset.placedItems === "0") warnings.push("layout does not fit the selected sheet");
    if (["sticker", "tray"].includes(settings.mode) && printTemplateImage && settings.templateSize && !printUsesSheet(settings)) warnings.push("turn off template canvas sizing to export a matching cutline");
    if (["sticker", "tray"].includes(settings.mode) && !printCutlineAligned(settings)) warnings.push("reset artwork transforms and remove imported print layers before exporting matching cutlines");
    if (settings.mode === "sticker" && settings.stickerGap === 0 && settings.stickerFinish === "kiss") warnings.push("allow space between kiss-cut contours");
    if (settings.mode === "tile" && ((["half-drop", "mirror"].includes(settings.patternStyle) && settings.patternCols % 2) || (["brick", "mirror"].includes(settings.patternStyle) && settings.patternRows % 2))) warnings.push("use even repeat counts for matching pattern edges");
    const placed = output.dataset.placedItems ? `, ${output.dataset.placedItems} item(s) placed` : "";
    printPreviewInfoCache = `${output.width} × ${output.height} px, ${widthIn.toFixed(2)} × ${heightIn.toFixed(2)} in at ${settings.dpi} DPI${placed}.${warnings.length ? ` Warning: ${warnings.join("; ")}.` : " Print-ready."}`;
    printInfo.textContent = printPreviewInfoCache;
  }
  function syncPrintPreviewZoomControl() {
    if (!printPreviewZoomInput || !printPreviewZoomOutput) return;
    printPreviewZoomInput.value = String(Math.round(printPreviewZoom * 100));
    printPreviewZoomOutput.textContent = `${Math.round(printPreviewZoom * 100)}%`;
  }

  return {
    printSettings, printLayerCanTransform, printLayerName, printLayerKind, printLayerPresent,
    defaultPrintLayerOrder, resetPrintLayerTransform, removeImportedPrintLayers, importBasePrintLayers,
    clearBasePrintLayers, printSources, makePrintLayerDocument, renderPrintLayerDocument, makePrintCanvas,
    drawPrintGuides, updatePrintFields, getPrintCanvas, drawPrintPreview, syncPrintPreviewZoomControl
  };
})();
