const {
  rgbToHex, updatePixelizerLabels, syncPixelizerSizeToProject, clearPixelizerPreview,
  schedulePixelizerPreview, importPixelizedImage, loadImageFile
} = (() => {
  // Module state
  let pixelizedPixels = null;
  let pixelizerFrame = 0;
  let pixelizerTmpCanvas = null;
  let pixelizerTmpCtx = null;
  let pixelizerPreviewBuffer = null;
  let pixelizerPreviewImage = null;
  let pixelizerPreviewBitmap = null;

  // Image pixelizer
  function quantizeChannel(value, levels) {
    if (levels <= 1) return value < 128 ? 0 : 255;
    return Math.round(Math.round((value / 255) * (levels - 1)) * (255 / (levels - 1)));
  }
  function rgbToHex(r, g, b) {
    return `#${HEX_BYTES[Math.max(0, Math.min(255, r))]}${HEX_BYTES[Math.max(0, Math.min(255, g))]}${HEX_BYTES[Math.max(0, Math.min(255, b))]}`;
  }
  function rgbaWord(r, g, b, a = 255) {
    return (a << 24) | (b << 16) | (g << 8) | r;
  }
  function updatePixelizerLabels() {
    const size = Number(pixelizeSizeInput.value);
    const levels = Number(pixelizeColorsInput.value);
    pixelizeSizeOutput.textContent = `${size} × ${size}`;
    pixelizeColorsOutput.textContent = `${levels} levels`;
  }
  function pixelizerProjectSize() {
    return Math.max(8, Math.min(512, Math.max(projectWidth(), projectHeight())));
  }
  function syncPixelizerSizeToProject(force = false) {
    if (!pixelizeSizeInput) return;
    pixelizeSizeInput.max = "512";
    const target = pixelizerProjectSize();
    const current = Number(pixelizeSizeInput.value) || 0;
    if (force || current < target) pixelizeSizeInput.value = String(target);
    updatePixelizerLabels();
  }
  function clearPixelizerPreview(message = "Upload an image to pixelize.") {
    pixelizePreviewCtx.clearRect(0, 0, pixelizePreviewCanvas.width, pixelizePreviewCanvas.height);
    pixelizePreviewCtx.fillStyle = canvasBackgroundColor();
    pixelizePreviewCtx.fillRect(0, 0, pixelizePreviewCanvas.width, pixelizePreviewCanvas.height);
    pixelizePreviewCtx.fillStyle = canvasInkColor();
    pixelizePreviewCtx.font = "bold 12px system-ui, sans-serif";
    pixelizePreviewCtx.textAlign = "center";
    pixelizePreviewCtx.fillText(message, pixelizePreviewCanvas.width / 2, pixelizePreviewCanvas.height / 2);
  }
  function ensurePixelizerCanvases(target) {
    if (!pixelizerTmpCanvas) {
      pixelizerTmpCanvas = document.createElement("canvas");
      pixelizerTmpCtx = pixelizerTmpCanvas.getContext("2d", { willReadFrequently: true });
    }
    if (pixelizerTmpCanvas.width !== target || pixelizerTmpCanvas.height !== target) {
      pixelizerTmpCanvas.width = target;
      pixelizerTmpCanvas.height = target;
      pixelizerPreviewBuffer = null;
      pixelizerPreviewImage = null;
      pixelizerPreviewBitmap = null;
    }
  }
  function makePixelizedPixels() {
    if (!importedImage) return null;
    const target = Math.max(1, Math.min(512, Number(pixelizeSizeInput.value) || pixelizerProjectSize()));
    const levels = Math.max(1, Math.min(256, Number(pixelizeColorsInput.value) || 2));
    const fit = pixelizeFitInput.checked;
    ensurePixelizerCanvases(target);
    const tx = pixelizerTmpCtx;
    tx.imageSmoothingEnabled = true;
    tx.clearRect(0, 0, target, target);

    let dw = target, dh = target, dx = 0, dy = 0;
    const imgRatio = importedImage.width / importedImage.height;
    if (fit) {
      if (imgRatio >= 1) { dw = target; dh = Math.max(1, Math.round(target / imgRatio)); dy = Math.floor((target - dh) / 2); }
      else { dh = target; dw = Math.max(1, Math.round(target * imgRatio)); dx = Math.floor((target - dw) / 2); }
    }
    tx.drawImage(importedImage, dx, dy, dw, dh);
    const data = tx.getImageData(0, 0, target, target);
    const out = new Array(target);
    if (!pixelizerPreviewBuffer || pixelizerPreviewBuffer.length !== target * target) pixelizerPreviewBuffer = new Uint32Array(target * target);
    pixelizerPreviewBuffer.fill(0);
    for (let y = 0; y < target; y++) {
      const row = new Array(target);
      const rowOffset = y * target;
      for (let x = 0; x < target; x++) {
        const idx = (rowOffset + x) * 4;
        const a = data.data[idx + 3];
        if (a < 20) { row[x] = null; continue; }
        const r = quantizeChannel(data.data[idx], levels);
        const g = quantizeChannel(data.data[idx + 1], levels);
        const b = quantizeChannel(data.data[idx + 2], levels);
        row[x] = rgbToHex(r, g, b);
        pixelizerPreviewBuffer[rowOffset + x] = rgbaWord(r, g, b);
      }
      out[y] = row;
    }
    pixelizerPreviewImage = new ImageData(new Uint8ClampedArray(pixelizerPreviewBuffer.buffer), target, target);
    return out;
  }
  function drawPixelizerPreview() {
    updatePixelizerLabels();
    pixelizedPixels = makePixelizedPixels();
    pixelizePreviewCtx.imageSmoothingEnabled = false;
    pixelizePreviewCtx.clearRect(0, 0, pixelizePreviewCanvas.width, pixelizePreviewCanvas.height);
    pixelizePreviewCtx.fillStyle = canvasBackgroundColor();
    pixelizePreviewCtx.fillRect(0, 0, pixelizePreviewCanvas.width, pixelizePreviewCanvas.height);
    if (!pixelizedPixels || !pixelizerPreviewImage) return clearPixelizerPreview();
    const size = pixelizedPixels.length;
    ensurePixelizerCanvases(size);
    pixelizerTmpCtx.putImageData(pixelizerPreviewImage, 0, 0);
    pixelizePreviewCtx.drawImage(pixelizerTmpCanvas, 0, 0, pixelizePreviewCanvas.width, pixelizePreviewCanvas.height);
  }
  function schedulePixelizerPreview() {
    updatePixelizerLabels();
    if (!importedImage) return;
    cancelAnimationFrame(pixelizerFrame);
    pixelizerFrame = requestAnimationFrame(drawPixelizerPreview);
  }
  function resamplePixelsToProject(sourcePixels, targetWidth, targetHeight = targetWidth) {
    const sourceHeight = sourcePixels.length;
    const sourceWidth = sourcePixels[0]?.length || sourceHeight;
    const out = blankPixels(targetWidth, targetHeight);
    for (let y = 0; y < targetHeight; y++) {
      for (let x = 0; x < targetWidth; x++) {
        const sx = Math.min(sourceWidth - 1, Math.floor((x / targetWidth) * sourceWidth));
        const sy = Math.min(sourceHeight - 1, Math.floor((y / targetHeight) * sourceHeight));
        out[y][x] = sourcePixels[sy]?.[sx] || null;
      }
    }
    return out;
  }
  function importPixelizedImage() {
    if (!pixelizedPixels) drawPixelizerPreview();
    if (!pixelizedPixels) return setStatus("Upload an image before importing.");
    pushHistory();
    const importedWidth = pixelizedPixels[0]?.length || pixelizedPixels.length;
    const importedHeight = pixelizedPixels.length;
    layer().pixels = resamplePixelsToProject(pixelizedPixels, projectWidth(), projectHeight());
    layer().sourceWidth = importedWidth;
    layer().sourceHeight = importedHeight;
    layer().sourceSize = Math.max(importedWidth, importedHeight);
    layer().sourcePixels = clone(pixelizedPixels);
    const colors = new Set(state.palette.map(c => c.toLowerCase()));
    pixelizedPixels.flat().forEach(c => { if (c && !colors.has(c.toLowerCase()) && state.palette.length < 64) { colors.add(c.toLowerCase()); state.palette.push(c); } });
    renderAll();
    setStatus(`Pixelized image imported at ${importedWidth} × ${importedHeight}.`);
  }
  function loadImageFile(file) {
    if (!file) return;
    if (file.size > MAX_IMPORT_FILE_BYTES) { setStatus("Image file too large."); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        if ((img.naturalWidth || img.width) * (img.naturalHeight || img.height) > MAX_IMAGE_SOURCE_PIXELS) { setStatus("Image dimensions are too large."); return; }
        importedImage = img;
        drawPixelizerPreview();
        setStatus(`Loaded ${file.name} for pixelizing.`);
      };
      img.onerror = () => setStatus("That image could not be loaded.");
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  return {
    rgbToHex, updatePixelizerLabels, syncPixelizerSizeToProject, clearPixelizerPreview,
    schedulePixelizerPreview, importPixelizedImage, loadImageFile
  };
})();
