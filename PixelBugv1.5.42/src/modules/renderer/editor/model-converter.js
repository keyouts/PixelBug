const {
  canvasToTransparentPixels, scheduleModelConverterPreview, openModelConverterModal, closeModelConverterModal,
  loadModelConverterFile, importModelConverterLayers, importModelConverterTurntableLayer
} = (() => {
  // Module state
  let modelConverterModel = null;
  let modelConverterFileName = "";
  let modelConverterViews = [];
  let modelConverterTurntableView = null;
  const MAX_MODEL_RENDER_TRIANGLES = 18000;
  let modelConverterPreviewFrame = 0;

  // Model rendering
  function rotateModelPoint(p, rx, ry, rz) {
    let { x, y, z } = p;
    const cx = Math.cos(rx), sx = Math.sin(rx);
    const cy = Math.cos(ry), sy = Math.sin(ry);
    const cz = Math.cos(rz), sz = Math.sin(rz);
    [y, z] = [y * cx - z * sx, y * sx + z * cx];
    [x, z] = [x * cy + z * sy, -x * sy + z * cy];
    [x, y] = [x * cz - y * sz, x * sz + y * cz];
    return { x, y, z };
  }
  function faceNormal(face) {
    const [a, b, c] = face;
    const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z;
    const vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    return { x: nx / len, y: ny / len, z: nz / len };
  }
  function shadeModelColor(hex, amount) {
    const n = parseInt(hex.slice(1), 16);
    const mix = amount < 0 ? 0 : 255;
    const t = Math.abs(amount) / 100;
    const r = Math.round(((n >> 16) & 255) * (1 - t) + mix * t);
    const g = Math.round(((n >> 8) & 255) * (1 - t) + mix * t);
    const b = Math.round((n & 255) * (1 - t) + mix * t);
    return rgbToHex(r, g, b);
  }
  function modelConverterColorMode() {
    return modelConverterColorModeInputs.find(input => input.checked)?.value || "model";
  }
  function modelConverterInkColor() {
    return modelConverterInkInput?.value || color || "#000000";
  }
  function modelViewColor(baseColor) {
    return modelConverterColorMode() === "ink" ? modelConverterInkColor() : (baseColor || "#8c8c8c");
  }
  function renderModelView(triangles, view, size, shaded) {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const cx = canvas.getContext("2d", { willReadFrequently: true });
    cx.imageSmoothingEnabled = false;
    const renderTriangles = triangles.length > MAX_MODEL_RENDER_TRIANGLES ? triangles.slice(0, MAX_MODEL_RENDER_TRIANGLES) : triangles;
    const rotated = renderTriangles.map(triangle => ({ color: triangle.color || null, points: triangle.points.map(p => rotateModelPoint(p, view.rx, view.ry, view.rz)) }));
    const scale = size * 0.78;
    const projected = rotated.map(triangle => ({
      color: triangle.color,
      normal: faceNormal(triangle.points),
      depth: triangle.points.reduce((sum, p) => sum + p.z, 0) / 3,
      pts: triangle.points.map(p => ({ x: Math.round(size / 2 + p.x * scale), y: Math.round(size / 2 - p.y * scale) }))
    })).sort((a, b) => a.depth - b.depth);
    projected.forEach(item => {
      const baseColor = modelViewColor(item.color);
      const light = Math.max(0.2, Math.min(1, 0.55 + item.normal.z * 0.45));
      cx.fillStyle = shaded ? shadeModelColor(baseColor, Math.round((light - 0.55) * 70)) : baseColor;
      cx.strokeStyle = cx.fillStyle;
      cx.beginPath();
      cx.moveTo(item.pts[0].x, item.pts[0].y);
      cx.lineTo(item.pts[1].x, item.pts[1].y);
      cx.lineTo(item.pts[2].x, item.pts[2].y);
      cx.closePath();
      cx.fill();
      cx.stroke();
    });
    return canvas;
  }
  function canvasToTransparentPixels(sourceCanvas) {
    const cx = sourceCanvas.getContext("2d", { willReadFrequently: true });
    const data = cx.getImageData(0, 0, sourceCanvas.width, sourceCanvas.height).data;
    return Array.from({ length: sourceCanvas.height }, (_, y) => Array.from({ length: sourceCanvas.width }, (_, x) => {
      const i = (y * sourceCanvas.width + x) * 4;
      return data[i + 3] < 16 ? null : rgbToHex(data[i], data[i + 1], data[i + 2]);
    }));
  }
  function modelViewDefinitions() {
    const d = Math.PI / 180;
    return [
      { name: "Front", rx: 0, ry: 0, rz: 0 },
      { name: "Back", rx: 0, ry: 180 * d, rz: 0 },
      { name: "Left", rx: 0, ry: -90 * d, rz: 0 },
      { name: "Right", rx: 0, ry: 90 * d, rz: 0 },
      { name: "Top", rx: -90 * d, ry: 0, rz: 0 },
      { name: "Iso", rx: -28 * d, ry: 42 * d, rz: 0 }
    ];
  }
  function modelTurntableDefinition() {
    const d = Math.PI / 180;
    const rx = Number(modelConverterTurntableXInput?.value) || 0;
    const ry = Number(modelConverterTurntableYInput?.value) || 0;
    const rz = Number(modelConverterTurntableZInput?.value) || 0;
    if (modelConverterTurntableXOutput) modelConverterTurntableXOutput.textContent = `${rx}°`;
    if (modelConverterTurntableYOutput) modelConverterTurntableYOutput.textContent = `${ry}°`;
    if (modelConverterTurntableZOutput) modelConverterTurntableZOutput.textContent = `${rz}°`;
    return { name: `Turntable ${rx}/${ry}/${rz}`, rx: rx * d, ry: ry * d, rz: rz * d };
  }
  function scheduleModelConverterPreview() {
    cancelAnimationFrame(modelConverterPreviewFrame);
    modelConverterPreviewFrame = requestAnimationFrame(updateModelConverterPreview);
  }
  function updateModelConverterPreview() {
    if (!modelConverterPreviewCtx) return;
    const size = Math.max(16, Math.min(Number(modelConverterSizeInput?.value) || 48, 128));
    if (modelConverterSizeOutput) modelConverterSizeOutput.textContent = `${size} × ${size}`;
    modelConverterPreviewCtx.fillStyle = canvasBackgroundColor();
    modelConverterPreviewCtx.fillRect(0, 0, modelConverterPreviewCanvas.width, modelConverterPreviewCanvas.height);
    modelConverterViews = [];
    modelConverterTurntableView = null;
    if (!modelConverterModel) {
      modelConverterPreviewCtx.fillStyle = canvasMutedColor();
      modelConverterPreviewCtx.font = "700 14px system-ui, sans-serif";
      modelConverterPreviewCtx.fillText("Upload OBJ/STL plus MTL and texture images when needed.", 18, 36);
      modelConverterPreviewCtx.fillText("Choose model colors or force every face to a picked ink color.", 18, 58);
      modelTurntableDefinition();
      return;
    }
    const shaded = modelConverterShadingInput?.checked !== false;
    const modeLabel = modelConverterColorMode() === "ink" ? `single ink color ${modelConverterInkColor()}` : "model colors";
    modelConverterViews = modelViewDefinitions().map(view => ({ ...view, canvas: renderModelView(modelConverterModel, view, size, shaded) }));
    modelConverterViews.forEach((view, index) => {
      const col = index % 3;
      const row = Math.floor(index / 3);
      const x = 18 + col * 122;
      const y = 22 + row * 106;
      modelConverterPreviewCtx.drawImage(view.canvas, x, y, 80, 80);
      modelConverterPreviewCtx.fillStyle = canvasInkColor();
      modelConverterPreviewCtx.font = "800 12px system-ui, sans-serif";
      modelConverterPreviewCtx.fillText(view.name, x, y + 94);
    });
    const custom = modelTurntableDefinition();
    modelConverterTurntableView = { ...custom, canvas: renderModelView(modelConverterModel, custom, size, shaded) };
    modelConverterPreviewCtx.fillStyle = canvasMutedColor();
    modelConverterPreviewCtx.font = "800 13px system-ui, sans-serif";
    modelConverterPreviewCtx.fillText("Turntable pick", 410, 24);
    modelConverterPreviewCtx.drawImage(modelConverterTurntableView.canvas, 410, 42, 116, 116);
    modelConverterPreviewCtx.fillStyle = canvasInkColor();
    modelConverterPreviewCtx.fillText("Import only this view", 410, 178);
    modelConverterPreviewCtx.fillStyle = canvasMutedColor();
    modelConverterPreviewCtx.font = "700 12px system-ui, sans-serif";
    modelConverterPreviewCtx.fillText(`Color mode: ${modeLabel}`, 410, 198);
  }
  function openModelConverterModal() {
    if (!modelConverterOverlay) return;
    modelConverterOverlay.hidden = false;
    openModelConverterBtn?.setAttribute("aria-expanded", "true");
    updateModelConverterPreview();
  }
  function closeModelConverterModal() {
    if (!modelConverterOverlay) return;
    modelConverterOverlay.hidden = true;
    openModelConverterBtn?.setAttribute("aria-expanded", "false");
  }
  async function loadModelConverterFile(file) {
    if (!file) return;
    try {
      modelConverterModel = await parseModelFile(file);
      const pickedFiles = Array.from(file?.length !== undefined ? file : [file]).filter(Boolean);
      const modelFile = pickedFiles.find(item => /\.(obj|stl)$/i.test(item.name)) || pickedFiles[0];
      modelConverterFileName = modelFile?.name || "3D model";
      updateModelConverterPreview();
      setStatus(`Loaded ${modelConverterFileName}. Use Model Colors for vertex colors, MTL colors/textures, or colored STL data; use One Ink Color to pick a flat color.`);
    } catch (err) {
      modelConverterModel = null;
      updateModelConverterPreview();
      setStatus(err.message || "Could not read model file.");
    }
  }
  function modelLayerFromView(view, visible = true) {
    const pixels = canvasToTransparentPixels(view.canvas);
    return { name: `3D ${view.name}`, visible, opacity: 1, pixels, sourceWidth: view.canvas.width, sourceHeight: view.canvas.height, sourcePixels: copyPixels(pixels) };
  }
  function importModelConverterLayers() {
    if (!modelConverterModel) { setStatus("Upload an OBJ or STL model first."); return; }
    updateModelConverterPreview();
    if (!modelConverterViews.length) return;
    pushHistory();
    const size = modelConverterViews[0].canvas.width;
    state.frames.splice(state.activeFrame + 1, 0, { duration: Number(frameDurationInput.value) || 120, layers: modelConverterViews.map((view, index) => modelLayerFromView(view, index === 0)) });
    state.activeFrame++;
    state.activeLayer = 0;
    state.width = size;
    state.height = size;
    state.size = size;
    normalizeProject();
    renderAll();
    closeModelConverterModal();
    saveLocal();
    setStatus(`Created six separate ${modelConverterColorMode() === "ink" ? "single-ink" : "model-colored"} view layers from ${modelConverterFileName || "3D model"}.`);
  }
  function importModelConverterTurntableLayer() {
    if (!modelConverterModel) { setStatus("Upload an OBJ or STL model first."); return; }
    updateModelConverterPreview();
    if (!modelConverterTurntableView) return;
    pushHistory();
    const size = modelConverterTurntableView.canvas.width;
    state.frames.splice(state.activeFrame + 1, 0, { duration: Number(frameDurationInput.value) || 120, layers: [modelLayerFromView(modelConverterTurntableView, true)] });
    state.activeFrame++;
    state.activeLayer = 0;
    state.width = size;
    state.height = size;
    state.size = size;
    normalizeProject();
    renderAll();
    closeModelConverterModal();
    saveLocal();
    setStatus(`Imported only the selected ${modelConverterColorMode() === "ink" ? "single-ink" : "model-colored"} turntable view from ${modelConverterFileName || "3D model"}.`);
  }

  return {
    canvasToTransparentPixels, scheduleModelConverterPreview, openModelConverterModal, closeModelConverterModal,
    loadModelConverterFile, importModelConverterLayers, importModelConverterTurntableLayer
  };
})();
