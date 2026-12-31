const {
  getShapeEnd, clampPixelPoint, applyTool, previewShape, drawShape, drawLine, floodFill, pickColor
} = (() => {
  function getShapeEnd(e) {
    const p = getPixel(e);
    if (!e.ctrlKey || !startPixel) return p;

    if (tool === "line") return snapLineEnd(p);
    if (tool === "rect" || tool === "ellipse") return snapBoxEnd(p);

    return p;
  }
  function clampPixelPoint(x, y) {
    return {
      x: Math.max(0, Math.min(projectWidth() - 1, x)),
      y: Math.max(0, Math.min(projectHeight() - 1, y))
    };
  }
  function snapBoxEnd(p) {
    const dx = p.x - startPixel.x;
    const dy = p.y - startPixel.y;
    const size = Math.max(Math.abs(dx), Math.abs(dy));
    return clampPixelPoint(
      startPixel.x + Math.sign(dx || 1) * size,
      startPixel.y + Math.sign(dy || 1) * size
    );
  }
  function snapLineEnd(p) {
    const dx = p.x - startPixel.x;
    const dy = p.y - startPixel.y;
    if (dx === 0 && dy === 0) return p;

    const angle = Math.atan2(dy, dx);
    const snapped = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
    const length = Math.max(Math.abs(dx), Math.abs(dy));

    return clampPixelPoint(
      Math.round(startPixel.x + Math.cos(snapped) * length),
      Math.round(startPixel.y + Math.sin(snapped) * length)
    );
  }
  function applyTool(e, initial) {
    const p = getPixel(e), l = layer().pixels;
    if (tool === "pencil" && tileStampMode && activeTile()) stampTileAt(p.x, p.y);
    else if (tool === "pencil") stampBrush(p.x, p.y, color, l);
    if (tool === "eraser") setPixel(p.x, p.y, null, l);
    if (tool === "fill" && initial) floodFill(p.x, p.y, l[p.y][p.x], color, l);
    if (tool === "eyedropper" && initial) pickColor(p.x, p.y);
    if (tool === "text" && initial) stampPixelText(p.x, p.y);
    if (initial) drawCanvas();
    else scheduleCanvasDraw();
  }
  function previewShape(end) {
    shapePreviewEnd = end;
    if (shapePreviewFrame) return;
    shapePreviewFrame = requestAnimationFrame(() => {
      shapePreviewFrame = 0;
      const nextEnd = shapePreviewEnd;
      shapePreviewEnd = null;
      if (previewLayerOwner !== "shape" || !previewLayer || previewLayer.length !== projectHeight()) {
        previewLayer = blankPixels(projectWidth(), projectHeight());
        previewLayerOwner = "shape";
        previewLayerPoints.clear();
      } else {
        clearPreviewPixels();
      }
      drawShape(startPixel, nextEnd, previewLayer);
      drawCanvas();
    });
  }
  function drawShape(a, b, target) {
    if (tool === "line") drawLine(a.x, a.y, b.x, b.y, target);
    if (tool === "rect") drawRect(a.x, a.y, b.x, b.y, target);
    if (tool === "ellipse") drawEllipse(a.x, a.y, b.x, b.y, target);
  }
  function drawLine(x0, y0, x1, y1, target) {
    let dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1, dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1, err = dx + dy;
    while (true) { stampBrush(x0, y0, color, target); if (x0 === x1 && y0 === y1) break; const e2 = 2 * err; if (e2 >= dy) { err += dy; x0 += sx; } if (e2 <= dx) { err += dx; y0 += sy; } }
  }
  function drawRect(x0, y0, x1, y1, target) {
    const minX = Math.min(x0, x1), maxX = Math.max(x0, x1), minY = Math.min(y0, y1), maxY = Math.max(y0, y1);
    for (let x = minX; x <= maxX; x++) { setPixel(x, minY, color, target); setPixel(x, maxY, color, target); }
    for (let y = minY; y <= maxY; y++) { setPixel(minX, y, color, target); setPixel(maxX, y, color, target); }
  }
  function drawEllipse(x0, y0, x1, y1, target) {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = Math.max(1, Math.abs(x1 - x0) / 2), ry = Math.max(1, Math.abs(y1 - y0) / 2);
    for (let t = 0; t < Math.PI * 2; t += 0.01) setPixel(Math.round(cx + Math.cos(t) * rx), Math.round(cy + Math.sin(t) * ry), color, target);
  }
  function floodFill(x, y, target, replacement, pixels) {
    if (target === replacement) return;
    const stack = [[x, y]];
    const w = projectWidth(), h = projectHeight();
    const seen = new Set();

    while (stack.length) {
      let [cx, cy] = stack.pop();
      if (cx < 0 || cy < 0 || cx >= w || cy >= h) continue;
      const key = `${cx},${cy}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (pixels[cy][cx] !== target) continue;

      paintPixel(cx, cy, replacement, pixels);
      stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
    }
  }
  function pickColor(x, y) {
    for (let i = frame().layers.length - 1; i >= 0; i--) { const l = frame().layers[i]; if (l.visible && l.pixels[y][x]) { color = l.pixels[y][x]; syncColorInputs(color); saveEditorPreferences(); setStatus(`Picked ${color}.`); return; } }
  }

  return {
    getShapeEnd, clampPixelPoint, applyTool, previewShape, drawShape, drawLine, floodFill, pickColor
  };
})();
