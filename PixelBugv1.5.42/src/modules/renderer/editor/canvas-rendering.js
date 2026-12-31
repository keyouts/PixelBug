const {
  renderAll, renderStoryboard, cellSize, isDarkTheme, canvasBackgroundColor, canvasGridColor, canvasInkColor,
  canvasMutedColor, drawCanvas, drawCanvasPaintRegion, clampKeyboardCursor, canvasPixelColorAt,
  announceKeyboardCursor, clippedLayerPixels, drawCompositedFrame, normalizeBlendMode, updatePixelBufferPixel,
  drawPixelGrid
} = (() => {
  // Module state
  const pixelColorCache = new Map();
  let gridBitmapCache = null;

  // Canvas draw
  function renderAll(options = {}) {
    RenderWorkflow.render(options, {
      invalidate: invalidateArtworkCaches,
      canvas: drawCanvas,
      frames: renderFrames,
      layers: renderLayers,
      palette: renderPalette,
      storyboard: renderStoryboard,
      tilemap: renderTilemapPanel,
      selection: updateSelectionStatus,
      playActive: () => playModeScreen,
      play: () => { renderPlayPanel(); drawPlayPreview(); },
      voxelActive: () => voxelModeScreen,
      voxel: renderVoxelMode,
      printActive: () => printMode,
      print: schedulePrintPreview,
      persist: saveLocal
    });
  }
  function renderStoryboard() {
    storyboardPreview.classList.toggle("hidden", !storyboardMode);
    if (!storyboardMode) return;
    const focusedFrame = storyboardPreview.contains(document.activeElement) ? Number(document.activeElement.dataset.frameIndex) : -1;
    storyboardPreview.replaceChildren();
    const w = projectWidth(), h = projectHeight();
    state.frames.forEach((f, i) => {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      c.draggable = true;
      c.dataset.frameIndex = String(i);
      c.title = `Frame ${i + 1} - drag to reorder`;
      c.setAttribute("aria-label", `Frame ${i + 1}. Drag or use Alt plus arrows to reorder.`);
      c.setAttribute("role", "button");
      c.setAttribute("aria-pressed", String(i === state.activeFrame));
      c.setAttribute("aria-keyshortcuts", "Alt+ArrowLeft Alt+ArrowRight");
      c.tabIndex = 0;
      c.className = i === state.activeFrame ? "active" : "";
      drawCompositedFrame(f, 1, c.getContext("2d"));
      c.addEventListener("click", () => {
        state.activeFrame = i;
        clampActive();
        syncControls();
        renderAll({ persist: false });
      });
      c.addEventListener("keydown", event => {
        if (!event.ctrlKey && !event.metaKey && !event.altKey && ["Enter", " "].includes(event.key)) {
          event.preventDefault();
          event.stopPropagation();
          c.click();
        } else if (event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && ["ArrowLeft", "ArrowRight"].includes(event.key)) {
          event.preventDefault();
          event.stopPropagation();
          const target = i + (event.key === "ArrowLeft" ? -1 : 1);
          if (target >= 0 && target < state.frames.length) {
            reorderFrame(i, target);
            storyboardPreview.querySelector(`[data-frame-index="${target}"]`)?.focus({ preventScroll: true });
          }
        }
      });
      c.addEventListener("dragstart", event => {
        frameDragIndex = i;
        c.classList.add("dragging");
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", String(i));
      });
      c.addEventListener("dragend", () => {
        frameDragIndex = -1;
        c.classList.remove("dragging");
        storyboardPreview.querySelectorAll(".drag-over").forEach(item => item.classList.remove("drag-over"));
      });
      c.addEventListener("dragover", event => {
        event.preventDefault();
        c.classList.add("drag-over");
      });
      c.addEventListener("dragleave", () => c.classList.remove("drag-over"));
      c.addEventListener("drop", event => {
        event.preventDefault();
        c.classList.remove("drag-over");
        const from = frameDragIndex >= 0 ? frameDragIndex : Number(event.dataTransfer.getData("text/plain"));
        reorderFrame(from, i);
      });
      storyboardPreview.appendChild(c);
    });
    if (focusedFrame >= 0) storyboardPreview.querySelector(`[data-frame-index="${Math.min(focusedFrame, state.frames.length - 1)}"]`)?.focus({ preventScroll: true });
  }
  // Canvas metrics
  function centerEditorCanvasFrame() {
    const frame = canvas.closest(".canvas-frame");
    if (!frame) return;
    const extraX = frame.scrollWidth - frame.clientWidth;
    const extraY = frame.scrollHeight - frame.clientHeight;
    if (extraX > 0) frame.scrollLeft = Math.round(extraX / 2);
    if (extraY > 0) frame.scrollTop = Math.round(extraY / 2);
  }
  function updateEditorCanvasMetrics() {
    const w = projectWidth(), h = projectHeight();
    const maxDisplay = 1024;
    const stageBox = canvas.closest(".stage-panel")?.getBoundingClientRect();
    const framePadding = 36;
    const availableWidth = Math.max(1, Math.floor((stageBox?.width || maxDisplay) - framePadding));
    const availableHeight = Math.max(1, Math.floor((window.innerHeight || maxDisplay) - 146));
    const ratio = Math.min(maxDisplay / w, maxDisplay / h, availableWidth / w, availableHeight / h);
    const pixelScale = Math.max(1, Math.floor(ratio));
    const nextWidth = Math.max(1, w * pixelScale);
    const nextHeight = Math.max(1, h * pixelScale);
    const key = `${w}:${h}:${nextWidth}:${nextHeight}:${pixelScale}`;
    if (editorCanvasMetricsCache === key) return;
    editorCanvasMetricsCache = key;
    canvas.width = nextWidth;
    canvas.height = nextHeight;
    canvas.style.width = `${nextWidth}px`;
    canvas.style.height = `${nextHeight}px`;
    canvas.style.aspectRatio = `${w} / ${h}`;
    gridPathCache = null;
    gridBitmapCache = null;
    requestAnimationFrame(centerEditorCanvasFrame);
  }
  function cellSize() { return Math.floor(Math.min(canvas.width / projectWidth(), canvas.height / projectHeight())); }
  function isDarkTheme() { return document.documentElement.dataset.theme === "dark"; }
  function canvasBackgroundColor() { return isDarkTheme() ? "#000" : "#fff"; }
  function canvasGridColor(alpha) { return isDarkTheme() ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`; }
  function canvasInkColor() { return isDarkTheme() ? "#fff" : "#000"; }
  function canvasMutedColor() { return isDarkTheme() ? "#aaa" : "#777"; }
  function drawCanvas() {
    canvasStrokeTracker.clear();
    updateEditorCanvasMetrics();
    const w = projectWidth(), h = projectHeight(), cell = cellSize();
    if (renderScratch.width !== w || renderScratch.height !== h) {
      renderScratch.width = w;
      renderScratch.height = h;
    }
    renderScratchCtx.clearRect(0, 0, w, h);
    renderScratchCtx.imageSmoothingEnabled = false;
    drawOnionFrames();
    drawCompositedFrame(frame(), 1, renderScratchCtx);
    if (previewLayer) drawPixelGrid(previewLayer, 1, renderScratchCtx);

    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = canvasBackgroundColor();
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(renderScratch, 0, 0, canvas.width, canvas.height);
    if (referenceImage) {
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.drawImage(referenceImage, 0, 0, canvas.width, canvas.height);
      ctx.restore();
    }
    if (showGrid) drawGrid(w, h, cell);
    drawSelectionOverlay(cell);
    drawKeyboardCursor(cell);
    tileRepeatController?.render(); }
  function drawCanvasPaintRegion(bounds) {
    updateEditorCanvasMetrics();
    const w = projectWidth(), h = projectHeight(), cell = cellSize();
    if (!bounds?.width || !bounds?.height || renderScratch.width !== w || renderScratch.height !== h) return drawCanvas();
    const sx = bounds.x, sy = bounds.y, sw = bounds.width, sh = bounds.height;
    renderScratchCtx.save();
    renderScratchCtx.beginPath();
    renderScratchCtx.rect(sx, sy, sw, sh);
    renderScratchCtx.clip();
    renderScratchCtx.clearRect(sx, sy, sw, sh);
    renderScratchCtx.imageSmoothingEnabled = false;
    drawOnionFrames();
    drawCompositedFrame(frame(), 1, renderScratchCtx);
    if (previewLayer) drawPixelGrid(previewLayer, 1, renderScratchCtx);
    renderScratchCtx.restore();
    const dx = sx * cell, dy = sy * cell, dw = sw * cell, dh = sh * cell;
    ctx.save();
    ctx.beginPath();
    ctx.rect(dx, dy, dw, dh);
    ctx.clip();
    ctx.fillStyle = canvasBackgroundColor();
    ctx.fillRect(dx, dy, dw, dh);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(renderScratch, sx, sy, sw, sh, dx, dy, dw, dh);
    if (referenceImage) { ctx.globalAlpha = 0.35; ctx.drawImage(referenceImage, 0, 0, canvas.width, canvas.height); ctx.globalAlpha = 1; }
    if (showGrid) drawGrid(w, h, cell);
    drawSelectionOverlay(cell);
    drawKeyboardCursor(cell);
    ctx.restore();
  }
  // Selection overlay
  function drawSelectionOverlay(cell) {
    if (selectionDrag?.mode === "polygon") {
      if (selectionBox) SelectionWorkflow.drawOverlay({ context: ctx, box: selectionBox, mask: selectionMask, cell, strokeStyle: canvasInkColor(), fillStyle: isDarkTheme() ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.08)", EditorFeatures });
      const points = selectionPolygonHover ? [...selectionPath, selectionPolygonHover] : selectionPath;
      if (points.length) {
        ctx.save();
        ctx.strokeStyle = canvasInkColor();
        ctx.lineWidth = Math.max(1, Math.min(2, cell));
        ctx.setLineDash(cell >= 4 ? [6, 4] : []);
        ctx.beginPath();
        points.forEach((point, index) => {
          const x = (point.x + 0.5) * cell, y = (point.y + 0.5) * cell;
          if (!index) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.restore();
      }
      return;
    }
    const box = activeSelectionBox();
    if (!box) return;
    SelectionWorkflow.drawOverlay({ context: ctx, box, mask: selectionDrag ? selectionDrag.previewMask : selectionMask, cell, strokeStyle: canvasInkColor(), fillStyle: isDarkTheme() ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.08)", EditorFeatures });
    if (!selectionDrag && selectionBox && ["select", "move"].includes(tool)) SelectionWorkflow.drawHandles({ context: ctx, box: selectionBox, cell, strokeStyle: canvasInkColor(), fillStyle: canvasBackgroundColor() });
  }
  function clampKeyboardCursor() {
    keyboardCursor.x = Math.max(0, Math.min(projectWidth() - 1, Number(keyboardCursor.x) || 0));
    keyboardCursor.y = Math.max(0, Math.min(projectHeight() - 1, Number(keyboardCursor.y) || 0));
    return keyboardCursor;
  }
  function canvasPixelColorAt(x, y) {
    for (let index = frame().layers.length - 1; index >= 0; index--) {
      const projectLayer = frame().layers[index];
      if (!projectLayer.visible) continue;
      const value = layerPlayablePixels(projectLayer)?.[y]?.[x];
      if (value) return value;
    }
    return null;
  }
  function announceKeyboardCursor(message = "") {
    const point = clampKeyboardCursor();
    const value = canvasPixelColorAt(point.x, point.y);
    const selection = selectionBox ? ` Selection ${selectionBox.w} by ${selectionBox.h} pixels.` : "";
    const detail = `Column ${point.x + 1} of ${projectWidth()}, row ${point.y + 1} of ${projectHeight()}, ${value ? `color ${value}` : "transparent"}.${selection}`;
    if (canvasCursorStatus) canvasCursorStatus.textContent = message ? `${message} ${detail}` : detail;
  }
  function drawKeyboardCursor(cell) {
    if (!keyboardCursorVisible || document.activeElement !== canvas) return;
    const point = clampKeyboardCursor();
    const x = point.x * cell;
    const y = point.y * cell;
    const centerX = x + cell / 2;
    const centerY = y + cell / 2;
    const stroke = (color, width, crosshair) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(crosshair ? [5, 4] : []);
      ctx.beginPath();
      if (crosshair) {
        ctx.moveTo(0, centerY);
        ctx.lineTo(canvas.width, centerY);
        ctx.moveTo(centerX, 0);
        ctx.lineTo(centerX, canvas.height);
      } else {
        ctx.rect(Math.round(x) + 1, Math.round(y) + 1, Math.max(1, Math.round(cell) - 2), Math.max(1, Math.round(cell) - 2));
      }
      ctx.stroke();
    };
    ctx.save();
    if (canvasCrosshairEnabled) {
      if (canvasHighContrastEnabled) stroke("#000000", 3, true);
      stroke(canvasHighContrastEnabled ? "#ffffff" : canvasInkColor(), canvasHighContrastEnabled ? 1 : 2, true);
    }
    if (canvasHighContrastEnabled) stroke("#000000", 5, false);
    stroke(canvasHighContrastEnabled ? "#ffffff" : canvasInkColor(), canvasHighContrastEnabled ? 2 : 3, false);
    ctx.restore();
  }
  function clippedLayerPixels(pixels, basePixels) {
    const output = blankPixels(projectWidth(), projectHeight());
    for (let y = 0; y < projectHeight(); y++) for (let x = 0; x < projectWidth(); x++) if (basePixels?.[y]?.[x] && pixels?.[y]?.[x]) output[y][x] = pixels[y][x];
    return output;
  }
  function drawCompositedFrame(f, alphaMul, targetCtx = ctx) {
    targetCtx.save();
    let clipBasePixels = null;
    const frameIndex = state.frames.indexOf(f);
    f.layers.forEach((l, layerIndex) => {
      const pixels = layerPlayablePixels(l, frameIndex, layerIndex);
      if (!l.clipping) clipBasePixels = pixels;
      if (!l.visible) return;
      targetCtx.globalCompositeOperation = normalizeBlendMode(l.blendMode);
      drawPixelGrid(l.clipping && clipBasePixels ? clippedLayerPixels(pixels, clipBasePixels) : pixels, l.opacity * alphaMul, targetCtx);
    });
    targetCtx.restore();
  }
  function normalizeBlendMode(mode) {
    return ["source-over", "multiply", "screen", "overlay", "darken", "lighten", "color-dodge", "color-burn", "hard-light", "soft-light", "difference", "exclusion"].includes(mode) ? mode : "source-over";
  }
  function pixelColorBytes(value) {
    if (!value) return [0, 0, 0, 0];
    const key = String(value).toLowerCase();
    if (pixelColorCache.has(key)) return pixelColorCache.get(key);
    let bytes = [0, 0, 0, 0];
    const short = key.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i);
    const full = key.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
    const rgb = key.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*(0|1|0?\.\d+))?\s*\)$/i);
    if (short) bytes = [parseInt(short[1] + short[1], 16), parseInt(short[2] + short[2], 16), parseInt(short[3] + short[3], 16), 255];
    else if (full) bytes = [parseInt(full[1], 16), parseInt(full[2], 16), parseInt(full[3], 16), 255];
    else if (rgb) bytes = [Math.min(255, Number(rgb[1])), Math.min(255, Number(rgb[2])), Math.min(255, Number(rgb[3])), Math.round((rgb[4] == null ? 1 : Number(rgb[4])) * 255)];
    pixelColorCache.set(key, bytes);
    return bytes;
  }
  function buildPixelBuffer(pixels) {
    const height = pixels.length;
    const width = Math.max(1, ...pixels.map(row => Array.isArray(row) ? row.length : 0));
    const bufferCanvas = document.createElement("canvas");
    bufferCanvas.width = width;
    bufferCanvas.height = Math.max(1, height);
    const bufferCtx = bufferCanvas.getContext("2d", { alpha: true });
    const imageData = bufferCtx.createImageData(width, Math.max(1, height));
    for (let y = 0; y < height; y++) {
      const row = pixels[y] || [];
      for (let x = 0; x < row.length; x++) {
        const bytes = pixelColorBytes(row[x]);
        const offset = (y * width + x) * 4;
        imageData.data[offset] = bytes[0];
        imageData.data[offset + 1] = bytes[1];
        imageData.data[offset + 2] = bytes[2];
        imageData.data[offset + 3] = bytes[3];
      }
    }
    bufferCtx.putImageData(imageData, 0, 0);
    const entry = { canvas: bufferCanvas, ctx: bufferCtx, imageData, width, height: Math.max(1, height), dirty: null };
    pixelBufferCache.set(pixels, entry);
    return entry;
  }
  function pixelBufferFor(pixels) {
    const width = Math.max(1, ...pixels.map(row => Array.isArray(row) ? row.length : 0));
    const height = Math.max(1, pixels.length);
    const cached = pixelBufferCache.get(pixels);
    if (!cached || cached.width !== width || cached.height !== height) return buildPixelBuffer(pixels);
    return cached;
  }
  function updatePixelBufferPixel(pixels, x, y, value) {
    const entry = pixelBufferCache.get(pixels);
    if (!entry || x < 0 || y < 0 || x >= entry.width || y >= entry.height) return;
    const bytes = pixelColorBytes(value);
    const offset = (y * entry.width + x) * 4;
    entry.imageData.data[offset] = bytes[0];
    entry.imageData.data[offset + 1] = bytes[1];
    entry.imageData.data[offset + 2] = bytes[2];
    entry.imageData.data[offset + 3] = bytes[3];
    const dirty = entry.dirty;
    entry.dirty = dirty ? { minX: Math.min(dirty.minX, x), minY: Math.min(dirty.minY, y), maxX: Math.max(dirty.maxX, x), maxY: Math.max(dirty.maxY, y) } : { minX: x, minY: y, maxX: x, maxY: y };
  }
  function flushPixelBuffer(entry) {
    if (!entry.dirty) return;
    const { minX, minY, maxX, maxY } = entry.dirty;
    entry.ctx.putImageData(entry.imageData, 0, 0, minX, minY, maxX - minX + 1, maxY - minY + 1);
    entry.dirty = null;
  }
  function drawPixelGrid(pixels, alpha, targetCtx = ctx) {
    if (!Array.isArray(pixels)) return;
    const entry = pixelBufferFor(pixels);
    flushPixelBuffer(entry);
    targetCtx.save();
    targetCtx.globalAlpha = alpha;
    targetCtx.drawImage(entry.canvas, 0, 0);
    targetCtx.restore();
  }
  function drawGrid(width, height, cell) {
    const step = Math.max(1, Math.ceil(4 / Math.max(cell, 1)));
    const alpha = cell >= 4 ? 0.18 : 0.24;
    const key = `${width}:${height}:${cell}:${canvas.width}:${canvas.height}:${step}:${isDarkTheme() ? "dark" : "light"}`;
    if (!gridBitmapCache || gridBitmapCache.key !== key) {
      const gridCanvas = document.createElement("canvas");
      gridCanvas.width = canvas.width;
      gridCanvas.height = canvas.height;
      const gridCtx = gridCanvas.getContext("2d", { alpha: true });
      gridCtx.strokeStyle = canvasGridColor(alpha);
      gridCtx.lineWidth = 1;
      gridCtx.beginPath();
      for (let x = 0; x <= width; x += step) {
        const px = Math.round(x * cell) + 0.5;
        gridCtx.moveTo(px, 0);
        gridCtx.lineTo(px, canvas.height);
      }
      for (let y = 0; y <= height; y += step) {
        const py = Math.round(y * cell) + 0.5;
        gridCtx.moveTo(0, py);
        gridCtx.lineTo(canvas.width, py);
      }
      gridCtx.stroke();
      gridBitmapCache = { key, canvas: gridCanvas };
      gridPathCache = null;
    }
    ctx.drawImage(gridBitmapCache.canvas, 0, 0);
  }

  return {
    renderAll, renderStoryboard, cellSize, isDarkTheme, canvasBackgroundColor, canvasGridColor, canvasInkColor,
    canvasMutedColor, drawCanvas, drawCanvasPaintRegion, clampKeyboardCursor, canvasPixelColorAt,
    announceKeyboardCursor, clippedLayerPixels, drawCompositedFrame, normalizeBlendMode, updatePixelBufferPixel,
    drawPixelGrid
  };
})();
