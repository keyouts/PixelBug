const {
  normalizeBrushId, normalizeBrushLabSettings, allBrushes, updateBrushLabControls, stampBrush, renderBrushLab,
  saveSelectionAsBrush, copyPixels, outlinePixels, offsetPixels, ditherPixels, parseHex, limitPixelsToPalette,
  syncEffectSelect, runSelectedEffect
} = (() => {
  // Module state
  const BUILT_IN_BRUSHES = [
    { id: "square", name: "Square", pixels: [["#"]] },
    { id: "plus", name: "Plus", pixels: [[null,"#",null],["#","#","#"],[null,"#",null]] },
    { id: "checker", name: "Checker", pixels: [["#",null,"#"],[null,"#",null],["#",null,"#"]] },
    { id: "dither", name: "Dither", patternKind: "dither", usesDensity: true, usesScale: true },
    { id: "checkerGrid", name: "Checker Grid", patternKind: "checker", usesScale: true },
    { id: "noise", name: "Noise", patternKind: "noise", usesDensity: true, usesScale: true },
    { id: "cluster", name: "Cluster", patternKind: "cluster", usesDensity: true, usesScale: true },
    { id: "hatch", name: "Hatch", patternKind: "hatch", usesDensity: true, usesScale: true },
    { id: "shadeLight", name: "Palette Lighten", specialKind: "shadeLight" },
    { id: "shadeDark", name: "Palette Darken", specialKind: "shadeDark" },
    { id: "selectiveErase", name: "Selective Eraser", specialKind: "selectiveErase", usesSourceColor: true },
    { id: "replace", name: "Replace Color", specialKind: "replace", usesSourceColor: true },
    { id: "grass", name: "Grass", pixels: [[null,"#",null],["#","#",null],[null,"#","#"]] }
  ];
  let brushOptionSignature = "";

  function normalizeBrushId(id) {
    const clean = String(id || "square");
    return ["dither25", "dither50", "dither75"].includes(clean) ? "dither" : clean;
  }
  function normalizeBrushLabSettings(settings) {
    const densityValue = Number(settings?.density);
    const scaleValue = Number(settings?.patternScale);
    const density = Math.max(0, Math.min(Number.isFinite(densityValue) ? Math.round(densityValue) : DEFAULT_BRUSH_LAB_SETTINGS.density, 100));
    const patternScale = Math.max(1, Math.min(Number.isFinite(scaleValue) ? Math.round(scaleValue) : DEFAULT_BRUSH_LAB_SETTINGS.patternScale, 4));
    const sourceColor = isHexColor(settings?.sourceColor) ? String(settings.sourceColor).toLowerCase() : DEFAULT_BRUSH_LAB_SETTINGS.sourceColor;
    return { density, patternScale, sourceColor };
  }
  function allBrushes() { return [...BUILT_IN_BRUSHES, ...customBrushes]; }
  function activeBrushDefinition() { return allBrushes().find(b => b.id === normalizeBrushId(activeBrushId)) || BUILT_IN_BRUSHES[0]; }
  function activeBrushSettings() { return { density: brushLabSettings.density / 100, scale: brushLabSettings.patternScale }; }
  function activeBrush() {
    const brush = activeBrushDefinition();
    if (!brush) return BUILT_IN_BRUSHES[0];
    if (brush.code || !brush.patternKind) return brush;
    return { ...brush, pixels: DrawingTools.brushPattern(brush.patternKind, activeBrushSettings()) };
  }
  function updateBrushLabControls() {
    const brush = activeBrushDefinition();
    const densityEnabled = Boolean(brush?.usesDensity);
    const scaleEnabled = Boolean(brush?.usesScale);
    const sourceEnabled = Boolean(brush?.usesSourceColor);
    if (brushDensityInput) {
      brushDensityInput.value = String(brushLabSettings.density);
      brushDensityInput.disabled = !densityEnabled;
      brushDensityInput.setAttribute("aria-disabled", String(!densityEnabled));
    }
    if (brushDensityOutput) brushDensityOutput.textContent = `${brushLabSettings.density}%`;
    if (brushPatternScaleInput) {
      brushPatternScaleInput.value = String(brushLabSettings.patternScale);
      brushPatternScaleInput.disabled = !scaleEnabled;
      brushPatternScaleInput.setAttribute("aria-disabled", String(!scaleEnabled));
    }
    if (brushPatternScaleOutput) brushPatternScaleOutput.textContent = `${brushLabSettings.patternScale}×`;
    if (brushSourceColorInput) {
      brushSourceColorInput.value = brushLabSettings.sourceColor;
      brushSourceColorInput.disabled = !sourceEnabled;
      brushSourceColorInput.setAttribute("aria-disabled", String(!sourceEnabled));
    }
  }
  function forBrushPoint(x, y, callback) {
    const half = Math.floor(brushSize / 2);
    for (let yy = y - half; yy <= y + half; yy++) for (let xx = x - half; xx <= x + half; xx++) mirroredPoints(xx, yy).forEach(callback);
  }
  function stampSpecialBrush(brush, x, y, c, target) {
    forBrushPoint(x, y, point => {
      const existing = target[point.y]?.[point.x];
      if (brush.specialKind === "selectiveErase" && String(existing || "").toLowerCase() === brushLabSettings.sourceColor) paintPixel(point.x, point.y, null, target);
      else if (brush.specialKind === "replace" && String(existing || "").toLowerCase() === brushLabSettings.sourceColor) paintPixel(point.x, point.y, c, target);
      else if (brush.specialKind === "shadeLight" && existing) paintPixel(point.x, point.y, DrawingTools.paletteStep(existing, state.palette, 1), target);
      else if (brush.specialKind === "shadeDark" && existing) paintPixel(point.x, point.y, DrawingTools.paletteStep(existing, state.palette, -1), target);
    });
  }
  function stampPatternBrush(brush, x, y, c, target) {
    const settings = activeBrushSettings();
    DrawingTools.patternStampPoints(brush.patternKind, x, y, settings).forEach(point => {
      mirroredPoints(point.x, point.y).forEach(mirrored => paintPixel(mirrored.x, mirrored.y, c, target));
    });
  }
  function stampBrush(x, y, c, target = layer().pixels) {
    const brush = activeBrush();
    if (!brush || brush.id === "square") return setPixel(x, y, c, target);
    if (brush.code) return stampCodeBrush(brush, x, y, c, target);
    if (brush.specialKind) return stampSpecialBrush(brush, x, y, c, target);
    if (brush.patternKind) return stampPatternBrush(brush, x, y, c, target);
    const rows = brush.pixels || [["#"]];
    const oy = Math.floor(rows.length / 2);
    const ox = Math.floor((rows[0]?.length || 1) / 2);
    rows.forEach((row, yy) => row.forEach((mark, xx) => {
      if (!mark) return;
      mirroredPoints(x + xx - ox, y + yy - oy).forEach(point => paintPixel(point.x, point.y, mark === "#" ? c : mark, target));
    }));
  }
  function stampCodeBrush(brush, x, y, c, target = layer().pixels) {
    runModBrushCode(brush.code, x, y, c, target)
      .then(result => {
        if (!applyBrushDots(result, x, y, c, target)) paintPixel(x, y, c, target);
        drawCanvas();
        renderFrames();
        saveLocal();
      })
      .catch(err => setStatus(`Brush error: ${err.message}`));
  }
  function syncBrushPresetOptions() {
    if (!brushPresetSelect) return;
    const brushes = allBrushes();
    const signature = JSON.stringify(brushes.map(brush => [String(brush.id), String(brush.name)]));
    if (signature === brushOptionSignature && brushPresetSelect.options.length === brushes.length) return;
    const fragment = document.createDocumentFragment();
    brushes.forEach(brush => {
      const option = document.createElement("option");
      option.value = brush.id;
      option.textContent = brush.name;
      fragment.appendChild(option);
    });
    brushPresetSelect.replaceChildren(fragment);
    brushOptionSignature = signature;
  }
  function renderBrushLab() {
    if (!brushPresetSelect) return;
    activeBrushId = normalizeBrushId(activeBrushId);
    brushLabSettings = normalizeBrushLabSettings(brushLabSettings);
    syncBrushPresetOptions();
    if (brushPresetSelect.value !== activeBrushId) brushPresetSelect.value = activeBrushId;
    updateBrushLabControls();
    if (brushPreview) {
      const rows = activeBrush().pixels || [["#"]];
      const previewSize = Math.max(rows.length, rows[0]?.length || 1);
      brushPreview.style.setProperty("--mini-preview-cell", `${Math.max(3, Math.min(11, Math.floor(144 / previewSize)))}px`);
      brushPreview.innerHTML = rows.map(row => `<div>${row.map(cell => `<span class="${cell ? "on" : "off"}"></span>`).join("")}</div>`).join("");
    }
  }
  function saveSelectionAsBrush() {
    if (!selectionBox) return setStatus("Make a selection before saving a brush.");
    const data = extractPixels(selectionBox, false);
    const id = `brush-${Date.now()}`;
    customBrushes.push({ id, name: `Brush ${customBrushes.length + 1}`, pixels: data.pixels.map(row => row.map(c => c ? "#" : null)) });
    activeBrushId = id;
    renderBrushLab();
    saveExtensionPrefs();
    setStatus("Selection saved as a brush preset.");
  }
  function copyPixels(pixels) { return pixels.map(row => row.slice()); }
  function forEachPixelNeighbor(x, y, cb) { [[1,0],[-1,0],[0,1],[0,-1]].forEach(([dx,dy]) => cb(x + dx, y + dy)); }
  function outlinePixels(pixels, outlineColor) {
    const out = copyPixels(pixels);
    for (let y = 0; y < projectHeight(); y++) for (let x = 0; x < projectWidth(); x++) {
      if (pixels[y][x]) continue;
      let edge = false;
      forEachPixelNeighbor(x, y, (nx, ny) => { if (pixels[ny]?.[nx]) edge = true; });
      if (edge) out[y][x] = outlineColor;
    }
    return out;
  }
  function offsetPixels(pixels, dx, dy, fill, under = false) {
    const out = under ? blankPixels(projectWidth(), projectHeight()) : copyPixels(pixels);
    for (let y = 0; y < projectHeight(); y++) for (let x = 0; x < projectWidth(); x++) if (pixels[y][x]) paintPixel(x + dx, y + dy, fill, out);
    if (under) for (let y = 0; y < projectHeight(); y++) for (let x = 0; x < projectWidth(); x++) if (pixels[y][x]) out[y][x] = pixels[y][x];
    return out;
  }
  function ditherPixels(pixels) {
    return pixels.map((row, y) => row.map((c, x) => (c && (x + y) % 2 === 0) ? c : null));
  }
  function hexDistance(a, b) {
    const aa = parseHex(a), bb = parseHex(b);
    if (!aa || !bb) return Number.MAX_SAFE_INTEGER;
    return (aa.r-bb.r)**2 + (aa.g-bb.g)**2 + (aa.b-bb.b)**2;
  }
  function parseHex(hex) {
    const m = String(hex).match(/^#([0-9a-f]{6})$/i);
    if (!m) return null;
    const n = parseInt(m[1], 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  function limitPixelsToPalette(pixels, palette) {
    const colors = palette.filter(isHexColor);
    if (!colors.length) return copyPixels(pixels);
    return pixels.map(row => row.map(c => c ? colors.reduce((best, next) => hexDistance(c, next) < hexDistance(c, best) ? next : best, colors[0]) : null));
  }
  function syncEffectSelect() {
    if (!effectSelect) return;
    const selected = effectSelect.value;
    effectSelect.innerHTML = "";
    PixelBug.effects.forEach(effect => {
      const option = document.createElement("option");
      option.value = effect.id;
      option.textContent = effect.name || effect.id;
      effectSelect.appendChild(option);
    });
    if (selected) effectSelect.value = selected;
  }
  async function runSelectedEffect(apply = false) {
    const effect = PixelBug.effects.get(effectSelect?.value);
    if (!effect) return setStatus("Choose an effect first.");
    try {
      const source = copyPixels(layer().pixels);
      const next = effect.code
        ? await runModEffectCode(effect.code, source, color)
        : effect.apply(source, PixelBug);
      if (!Array.isArray(next)) return setStatus("Effect did not return pixels.");
      if (apply) {
        pushHistory();
        layer().pixels = next;
        effectPreview = null;
        previewLayer = null;
        previewLayerOwner = "";
        previewLayerPoints.clear();
        renderAll();
        saveLocal();
        setStatus("Effect applied to active layer.");
      } else {
        effectPreview = next;
        previewLayer = effectPreview;
        previewLayerOwner = "effect";
        previewLayerPoints.clear();
        drawCanvas();
        setStatus("Effect preview on. Apply or Clear to continue.");
      }
    } catch (err) {
      setStatus(`Effect error: ${err.message}`);
    }
  }

  return {
    normalizeBrushId, normalizeBrushLabSettings, allBrushes, updateBrushLabControls, stampBrush, renderBrushLab,
    saveSelectionAsBrush, copyPixels, outlinePixels, offsetPixels, ditherPixels, parseHex, limitPixelsToPalette,
    syncEffectSelect, runSelectedEffect
  };
})();
