const {
  scheduleCanvasDraw, cancelShapePreview, clearPreviewPixels, beginDraw, moveDraw, endDraw
} = (() => {
  // Module state
  let canvasDrawFrame = 0;

  function scheduleCanvasDraw() {
    if (canvasDrawFrame) return;
    canvasDrawFrame = requestAnimationFrame(() => {
      canvasDrawFrame = 0;
      const dirty = canvasStrokeTracker.take(projectWidth(), projectHeight(), Math.max(1, Math.ceil(brushSize / 2)));
      if (dirty && drawing) drawCanvasPaintRegion(dirty);
      else drawCanvas();
    });
  }
  function cancelCanvasDraw() {
    if (!canvasDrawFrame) return;
    cancelAnimationFrame(canvasDrawFrame);
    canvasDrawFrame = 0;
  }
  function cancelShapePreview() {
    if (shapePreviewFrame) cancelAnimationFrame(shapePreviewFrame);
    shapePreviewFrame = 0;
    shapePreviewEnd = null;
  }
  function clearPreviewPixels() {
    if (!previewLayer || !previewLayerPoints.size) return;
    const w = projectWidth();
    const points = Array.from(previewLayerPoints);
    previewLayerPoints.clear();
    points.forEach(pointKey => setPixelDirect(pointKey % w, Math.floor(pointKey / w), null, previewLayer));
  }
  function beginDraw(e) {
    if (touchMode && e.pointerType === "touch") {
      touchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touchPointers.size > 1) {
        cancelTouchCanvasGesture();
        const frame = canvas.closest(".canvas-frame"), center = touchPointerCenter();
        touchPan = { x: center?.x || e.clientX, y: center?.y || e.clientY, scrollLeft: frame?.scrollLeft || 0, scrollTop: frame?.scrollTop || 0 };
        canvas.setPointerCapture?.(e.pointerId);
        e.preventDefault();
        return;
      }
    }
    startPixel = stabilizedFreehandActive() ? resetStabilizePointer(e) : getPixel(e);
    keyboardCursor = { ...startPixel };
    keyboardSelectionAnchor = null;
    if (tool === "select") { beginSelection(e); return; }
    if (tool === "move") { beginMoveTool(e); return; }
    if (tool === "clone" && e.altKey) { drawing = false; photoshopWorkflowController.setCloneSource(startPixel); return; }
    if (tool === "clone" && !photoshopWorkflowController.hasCloneSource()) { drawing = false; setStatus("Alt-click the canvas to set a clone source first."); return; }
    if (tool === "magicEraser") { pushHistory(); clearLayerSource(); const changed = photoshopWorkflowController.eraseConnected(startPixel); if (!changed) { cancelPendingHistory(); setStatus("Choose a painted pixel to use Magic Eraser."); return; } setLayerSource(layer()); renderAll(); setStatus(`Magic Eraser cleared ${changed} pixel${changed === 1 ? "" : "s"}.`); return; }
    drawing = true;
    pushHistory();
    if (tool !== "eyedropper") clearLayerSource();
    if (tool === "clone") { photoshopWorkflowController.beginClone(startPixel); drawCanvas(); }
    else if (stabilizedFreehandActive()) { applyFreehandPoint(startPixel); drawCanvas(); }
    else applyTool(e, true);
    canvas.setPointerCapture?.(e.pointerId);
  }
  function moveDraw(e) {
    if (touchMode && e.pointerType === "touch" && touchPointers.has(e.pointerId)) touchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touchMode && e.pointerType === "touch" && touchPan) {
      const frame = canvas.closest(".canvas-frame"), center = touchPointerCenter();
      if (frame && center) { frame.scrollLeft = touchPan.scrollLeft - (center.x - touchPan.x); frame.scrollTop = touchPan.scrollTop - (center.y - touchPan.y); }
      e.preventDefault();
      return;
    }
    if (!drawing) { if (tool === "select" && selectionDrag?.mode === "polygon") moveSelection(e); return; }
    if (tool === "select" || tool === "move") { moveSelection(e); return; }
    if (tool === "clone") { photoshopWorkflowController.moveClone(getPixel(e)); scheduleCanvasDraw(); return; }
    if (["line", "rect", "ellipse"].includes(tool)) { previewShape(getShapeEnd(e)); return; }
    if (stabilizedFreehandActive()) { applyStabilizedFreehand(e); return; }
    applyTool(e, false);
  }
  function endDraw(e) {
    if (touchMode && e.pointerType === "touch") {
      touchPointers.delete(e.pointerId);
      if (touchPointers.size < 2) touchPan = null;
    }
    if (!drawing) { resetStabilizePointer(); return; }
    if (tool === "select" || tool === "move") { endSelection(e); resetStabilizePointer(); return; }
    if (stabilizedFreehandActive() && e.type === "pointerup") applyStabilizedFreehand(e, true);
    cancelCanvasDraw();
    if (["line", "rect", "ellipse"].includes(tool)) { cancelShapePreview(); drawShape(startPixel, getShapeEnd(e), layer().pixels); previewLayer = null; previewLayerOwner = ""; previewLayerPoints.clear(); }
    if (tool === "clone") photoshopWorkflowController.endClone();
    drawing = false;
    resetStabilizePointer();
    invalidateArtworkCaches();
    drawCanvas();
    renderFrames();
    saveLocal();
  }

  return {
    scheduleCanvasDraw, cancelShapePreview, clearPreviewPixels, beginDraw, moveDraw, endDraw
  };
})();
