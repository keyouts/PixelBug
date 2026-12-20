const {
  rememberVoxelModeViewCanvas, updateVoxelModeToolButtons, voxelModeViewName, voxelModeCameraAngles,
  updateVoxelModeViewControls, voxelModeYawAngle, syncVoxelModeTurntableAngle, setVoxelModeCamera,
  orbitVoxelModeCamera, resetVoxelModeCamera, renderVoxelModeCameraViews, saveVoxelModeCameraView,
  loadVoxelModeCameraView, deleteVoxelModeCameraView, focusVoxelModeSelection, renderVoxelModePalette,
  syncVoxelModeControls, resizeVoxelModeCanvasBuffers, scheduleVoxelModeCanvasRender,
  drawVoxelModeAnimationOnionPreview, drawVoxelModeSlice, drawVoxelModeSliceChanges, voxelModeCanvasCell,
  voxelModeStabilizedStrokeActive, resetVoxelStabilizePointer, stabilizedVoxelPointerCell,
  voxelModeStampSegment
} = (() => {
  // Module state
  const VOXEL_MODE_CAMERA_LABELS = ["Front", "Right", "Back", "Left", "Top", "Bottom", "Isometric"];
  let voxelModeCanvasResizeFrame = 0;

  // Camera controls
  function rememberVoxelModeViewCanvas(model = voxelModel()) {
    if (!Array.isArray(model.viewCanvases) || model.viewCanvases.length < VOXEL_MODE_VIEW_LABELS.length) model.viewCanvases = defaultVoxelViewCanvases(model.width, model.height, model.depth, model.origin);
    const index = voxelModeActiveCanvasIndex(model);
    model.viewCanvases[index] = normalizeVoxelViewCanvas({ ...model.viewCanvases[index], plane: model.activePlane, slice: model.activeSlice }, index, model.width, model.height, model.depth, model.origin);
  }
  function updateVoxelModeToolButtons() {
    const activeTool = voxelModel().tool;
    const rigMode = voxelModeBoneDraw.active || voxelModeBoneEdit.active || voxelModeBindPaint.active || voxelModeWeightPaint.active;
    let label = "Tool";
    voxelModeToolButtons.forEach(button => {
      const active = !rigMode && button.dataset.voxelTool === activeTool;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
      if (active) label = button.textContent.trim();
    });
    if (voxelModeToolStatus) voxelModeToolStatus.textContent = voxelModeBoneEdit.active ? "Editing Joints" : voxelModeBoneDraw.active ? "Drawing Bones" : voxelModeBindPaint.active ? "Painting Bind" : voxelModeWeightPaint.active ? "Painting Weight" : label;
  }
  function voxelModeViewName(index = voxelModel().cameraPreset) {
    if (index < 0) return "Custom";
    return VOXEL_MODE_CAMERA_LABELS[Math.max(0, Math.min(Math.round(Number(index) || 0), VOXEL_MODE_CAMERA_LABELS.length - 1))] || "Custom";
  }
  function voxelModeCameraAngles(model = voxelModel()) {
    return {
      yaw: model.turntable === true ? voxelModeTurntableAngle : Number(model.cameraYaw) || 0,
      pitch: Math.max(-Math.PI / 2, Math.min(Number(model.cameraPitch) || 0, Math.PI / 2))
    };
  }
  function updateVoxelModeViewControls() {
    const model = voxelModel();
    const turntable = model.turntable === true;
    const activeCamera = Math.round(Number(model.cameraPreset));
    voxelModeViewButtons.forEach(button => {
      const active = !turntable && Number(button.dataset.voxelCamera) === activeCamera;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    if (voxelModeTurntableBtn) {
      voxelModeTurntableBtn.classList.toggle("active", turntable);
      voxelModeTurntableBtn.setAttribute("aria-pressed", String(turntable));
      voxelModeTurntableBtn.textContent = turntable ? "Stop Turntable" : "Turntable";
    }
    const zoomPercent = Math.round((Number(model.cameraZoom) || 1) * 100);
    if (voxelModeZoomInput) {
      voxelModeZoomInput.value = String(zoomPercent);
      voxelModeZoomInput.setAttribute("aria-valuetext", `${zoomPercent}%`);
    }
    if (voxelModeZoomOutput) voxelModeZoomOutput.textContent = `${zoomPercent}%`;
    if (voxelModeViewLabel) {
      const cameraName = turntable ? "Turntable" : voxelModeViewName(activeCamera);
      voxelModeViewLabel.textContent = `Edit: ${model.activePlane.toUpperCase()} ${voxelModeSliceLabel()} • Camera: ${cameraName} • Zoom ${zoomPercent}%`;
    }
    if (voxelModeSliceTitle) voxelModeSliceTitle.textContent = `${model.activePlane.toUpperCase()} Slice Editor`;
  }
  function voxelModeYawAngle(model = voxelModel()) {
    return voxelModeCameraAngles(model).yaw;
  }
  function syncVoxelModeTurntableAngle() {
    if (!voxelModel().turntable) voxelModeTurntableAngle = Number(voxelModel().cameraYaw) || 0;
  }
  function setVoxelModeCamera(preset, message = "Voxel camera changed.") {
    const model = voxelModel();
    const index = Math.max(0, Math.min(Math.round(Number(preset) || 0), VOXEL_MODE_CAMERA_PRESETS.length - 1));
    const camera = VOXEL_MODE_CAMERA_PRESETS[index];
    model.turntable = false;
    model.cameraPreset = index;
    model.cameraYaw = camera.yaw;
    model.cameraPitch = camera.pitch;
    voxelModePreviewHover = null;
    model.viewYaw = Math.min(index, VOXEL_MODE_VIEW_LABELS.length - 1);
    syncVoxelModeTurntableAngle();
    updateVoxelModeTurntableLoop();
    renderVoxelMode();
    saveLocal();
    setStatus(message || `${voxelModeViewName(index)} camera selected.`);
  }
  function orbitVoxelModeCamera(deltaYaw = 0, deltaPitch = 0, persist = true) {
    const model = voxelModel();
    model.turntable = false;
    model.cameraPreset = -1;
    model.cameraYaw = (Number(model.cameraYaw) || 0) + deltaYaw;
    model.cameraPitch = Math.max(-Math.PI / 2, Math.min((Number(model.cameraPitch) || 0) + deltaPitch, Math.PI / 2));
    voxelModePreviewHover = null;
    syncVoxelModeTurntableAngle();
    updateVoxelModeTurntableLoop();
    updateVoxelModeViewControls();
    drawVoxelModePreview();
    if (persist) saveLocal();
  }
  function resetVoxelModeCamera() {
    const model = voxelModel();
    model.cameraZoom = 1;
    model.cameraPanX = 0;
    model.cameraPanY = 0;
    setVoxelModeCamera(6, "Voxel camera reset to isometric.");
  }
  function renderVoxelModeCameraViews() {
    if (!voxelModeCameraViewSelect) return;
    const views = Array.isArray(voxelModel().cameraViews) ? voxelModel().cameraViews : [];
    const selected = voxelModeCameraViewSelect.value;
    voxelModeCameraViewSelect.innerHTML = views.length ? "" : '<option value="">No saved views</option>';
    views.forEach(view => {
      const option = document.createElement("option");
      option.value = view.id;
      option.textContent = view.name;
      voxelModeCameraViewSelect.appendChild(option);
    });
    if (views.some(view => view.id === selected)) voxelModeCameraViewSelect.value = selected;
    const hasView = Boolean(views.find(view => view.id === voxelModeCameraViewSelect.value));
    if (voxelModeCameraViewLoadBtn) voxelModeCameraViewLoadBtn.disabled = !hasView;
    if (voxelModeCameraViewDeleteBtn) voxelModeCameraViewDeleteBtn.disabled = !hasView;
  }
  function saveVoxelModeCameraView() {
    const model = voxelModel();
    const name = voxelModeCleanPartName(voxelModeCameraViewNameInput?.value, `View ${model.cameraViews.length + 1}`).slice(0, 24);
    const view = VoxelFeatures?.cameraView ? VoxelFeatures.cameraView({ name, yaw: model.cameraYaw, pitch: model.cameraPitch, zoom: model.cameraZoom, panX: model.cameraPanX, panY: model.cameraPanY, projection: model.projection }) : { name, yaw: model.cameraYaw, pitch: model.cameraPitch, zoom: model.cameraZoom, panX: model.cameraPanX, panY: model.cameraPanY, projection: model.projection };
    const id = `${voxelModeCleanPartId(`camera-${name}`) || "camera"}-${Date.now().toString(36)}`;
    model.cameraViews = [...model.cameraViews, { id, ...view }].slice(-12);
    renderVoxelModeCameraViews();
    voxelModeCameraViewSelect.value = id;
    if (voxelModeCameraViewNameInput) voxelModeCameraViewNameInput.value = "";
    saveLocal();
    setStatus(`Saved camera view ${view.name}.`);
  }
  function loadVoxelModeCameraView() {
    const model = voxelModel();
    const view = model.cameraViews.find(item => item.id === voxelModeCameraViewSelect?.value);
    if (!view) return setStatus("Choose a saved camera view first.");
    model.turntable = false;
    model.cameraPreset = -1;
    model.cameraYaw = view.yaw;
    model.cameraPitch = view.pitch;
    model.cameraZoom = view.zoom;
    model.cameraPanX = view.panX;
    model.cameraPanY = view.panY;
    model.projection = view.projection;
    syncVoxelModeTurntableAngle();
    updateVoxelModeTurntableLoop();
    syncVoxelModeControls();
    drawVoxelModePreview();
    saveLocal();
    setStatus(`Loaded camera view ${view.name}.`);
  }
  function deleteVoxelModeCameraView() {
    const model = voxelModel();
    const view = model.cameraViews.find(item => item.id === voxelModeCameraViewSelect?.value);
    if (!view) return setStatus("Choose a saved camera view first.");
    model.cameraViews = model.cameraViews.filter(item => item.id !== view.id);
    renderVoxelModeCameraViews();
    saveLocal();
    setStatus(`Deleted camera view ${view.name}.`);
  }
  function focusVoxelModeSelection() {
    const model = voxelModel();
    const cubes = voxelModeSelectedCubes();
    if (!cubes.length) return setStatus("Select voxels before focusing the camera.");
    const box = voxelModeBoxFromCubes(cubes);
    const size = Math.max(box.maxX - box.minX + 1, box.maxY - box.minY + 1, box.maxZ - box.minZ + 1);
    const modelSize = Math.max(model.width, model.height, model.depth);
    model.turntable = false;
    model.cameraPreset = -1;
    model.cameraZoom = Math.max(0.35, Math.min(5, modelSize / Math.max(1, size) * 0.72));
    model.cameraPanX = 0;
    model.cameraPanY = 0;
    const { yaw, pitch } = voxelModeCameraAngles(model);
    const bounds = voxelModePreviewCornerBounds(model, yaw, pitch);
    const transform = voxelModePreviewTransform(bounds, model);
    const center = voxelModeCameraPoint((box.minX + box.maxX + 1) / 2, (box.minY + box.maxY + 1) / 2, (box.minZ + box.maxZ + 1) / 2, model, yaw, pitch);
    const point = voxelModeScreenPoints([center], transform)[0];
    model.cameraPanX = voxelModePreviewCanvas.width / 2 - point.x;
    model.cameraPanY = voxelModePreviewCanvas.height / 2 - point.y;
    syncVoxelModeTurntableAngle();
    updateVoxelModeViewControls();
    drawVoxelModePreview();
    saveLocal();
    setStatus(`Focused the camera on ${cubes.length} selected voxel${cubes.length === 1 ? "" : "s"}.`);
  }
  function renderVoxelModePalette() {
    if (!voxelModePalette) return;
    voxelModePalette.innerHTML = "";
    const colors = activePreset().colors.length ? activePreset().colors : state.palette || DEFAULT_PALETTE;
    colors.forEach(c => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "swatch" + (String(c).toLowerCase() === String(color).toLowerCase() ? " active" : "");
      button.style.background = c;
      button.setAttribute("aria-label", `Use voxel color ${c}`);
      button.onclick = () => {
        color = c;
        syncColorInputs(color);
        renderPalette();
        renderVoxelModePalette();
        saveEditorPreferences();
        setStatus(`Voxel color ${c} selected.`);
      };
      voxelModePalette.appendChild(button);
    });
  }
  function syncVoxelModeControls() {
    const model = voxelModel();
    const sliceMax = voxelModeSliceMax(model.activePlane);
    model.activeSlice = Math.max(0, Math.min(Math.round(Number(model.activeSlice) || 0), sliceMax));
    if (voxelModeColorInput) voxelModeColorInput.value = color;
    if (voxelModeMaterialSelect) voxelModeMaterialSelect.value = model.activeMaterial || "matte";
    if (voxelModeRendererSelect) voxelModeRendererSelect.value = model.renderer || "webgl";
    if (voxelModeProjectionSelect) voxelModeProjectionSelect.value = model.projection || "orthographic";
    if (voxelModeLightingSelect) voxelModeLightingSelect.value = model.lightingPreset || "studio";
    if (voxelModeLightYawInput) voxelModeLightYawInput.value = String(Math.round(Number(model.lightYaw) || 0));
    if (voxelModeLightYawOutput) voxelModeLightYawOutput.textContent = `${Math.round(Number(model.lightYaw) || 0)}°`;
    if (voxelModeLightPitchInput) voxelModeLightPitchInput.value = String(Math.round(Number(model.lightPitch) || 0));
    if (voxelModeLightPitchOutput) voxelModeLightPitchOutput.textContent = `${Math.round(Number(model.lightPitch) || 0)}°`;
    if (voxelModeAmbientInput) voxelModeAmbientInput.value = String(Math.round(Number(model.ambient) || 42));
    if (voxelModeAmbientOutput) voxelModeAmbientOutput.textContent = `${Math.round(Number(model.ambient) || 42)}%`;
    if (voxelModeAoInput) voxelModeAoInput.checked = model.ambientOcclusion !== false;
    if (voxelModeShadowsInput) voxelModeShadowsInput.checked = model.floorShadow !== false;
    if (voxelModeFloorModeInput) voxelModeFloorModeInput.checked = model.groundPlane !== false;
    if (voxelModeFogInput) voxelModeFogInput.checked = model.depthFog === true;
    if (voxelModeOutlineSelect) voxelModeOutlineSelect.value = model.outlineMode || "all";
    if (voxelModeFourViewInput) voxelModeFourViewInput.checked = model.fourView === true;
    if (voxelModeAxesInput) voxelModeAxesInput.checked = model.showAxes !== false;
    if (voxelModeShapeFillSelect) voxelModeShapeFillSelect.value = model.shapeStyle || "filled";
    if (voxelModeShapeWallInput) { voxelModeShapeWallInput.value = String(model.shapeWall || 1); voxelModeShapeWallInput.disabled = model.shapeStyle !== "hollow"; }
    if (voxelModeCylinderAxisSelect) voxelModeCylinderAxisSelect.value = model.cylinderAxis || "y";
    if (voxelModeMultiView) voxelModeMultiView.hidden = model.fourView !== true;
    if (voxelModeBrushSizeInput) voxelModeBrushSizeInput.value = String(model.brushSize);
    if (voxelModeBrushOutput) voxelModeBrushOutput.textContent = `${model.brushSize} voxel${model.brushSize === 1 ? "" : "s"}`;
    if (voxelModeBrushDepthInput) voxelModeBrushDepthInput.value = String(voxelModeBrushDepth(model));
    if (voxelModeBrushDepthOutput) voxelModeBrushDepthOutput.textContent = `${voxelModeBrushDepth(model)} slice${voxelModeBrushDepth(model) === 1 ? "" : "s"}`;
    const origin = normalizeVoxelOrigin(model.origin, model.width, model.height, model.depth);
    if (voxelModeOriginReadout) voxelModeOriginReadout.textContent = `Origin: X ${origin.x} · Y ${origin.y} · Z ${origin.z}`;
    if (voxelModeGridInput) voxelModeGridInput.checked = model.showGrid !== false;
    if (voxelModeOpenImportBoundsInput) voxelModeOpenImportBoundsInput.checked = model.openImportBounds === true;
    if (voxelModeMirrorXInput) voxelModeMirrorXInput.checked = model.mirrorX === true;
    if (voxelModeMirrorYInput) voxelModeMirrorYInput.checked = model.mirrorY === true;
    if (voxelModeMirrorZInput) voxelModeMirrorZInput.checked = model.mirrorZ === true;
    if (voxelModeGhostInput) voxelModeGhostInput.checked = model.ghostSlices === true;
    if (voxelModePlaneSelect) voxelModePlaneSelect.value = model.activePlane;
    if (voxelModeSliceInput) {
      voxelModeSliceInput.max = String(sliceMax);
      voxelModeSliceInput.value = String(model.activeSlice);
    }
    if (voxelModeSliceOutput) voxelModeSliceOutput.textContent = voxelModeSliceLabel();
    if (voxelModeWidthInput) voxelModeWidthInput.value = String(model.width);
    if (voxelModeHeightInput) voxelModeHeightInput.value = String(model.height);
    if (voxelModeDepthInput) voxelModeDepthInput.value = String(model.depth);
    if (voxelModeInfo) {
      const totalCount = voxelModeMap().size;
      const sliceCount = voxelModeSliceCubeCount(model.activePlane, model.activeSlice);
      const sliceState = sliceCount ? `${sliceCount} cube${sliceCount === 1 ? "" : "s"}` : "empty slice";
      voxelModeInfo.textContent = `${model.width} × ${model.height} × ${model.depth} • ${totalCount} cube${totalCount === 1 ? "" : "s"} total • ${voxelModeSliceLabel()}: ${sliceState} • Origin X ${origin.x}, Y ${origin.y}, Z ${origin.z}`;
    }
    if (voxelModeUndoBtn) voxelModeUndoBtn.disabled = !voxelModeUndoStack.length;
    if (voxelModeRedoBtn) voxelModeRedoBtn.disabled = !voxelModeRedoStack.length;
    updateVoxelModeToolButtons();
    updateVoxelModeViewControls();
    renderVoxelModeStampList();
    renderVoxelModeCameraViews();
    renderVoxelModePartControls();
    updateVoxelModeBoneControls();
    updateVoxelModeSelectionControls();
    updateVoxelModeAnimationControls();
    renderVoxelModePalette();
  }
  function resizeVoxelModeCanvasBuffer(canvasEl, aspectRatio = 1) {
    if (!canvasEl) return false;
    const fallbackWidth = Number(canvasEl.getAttribute("width")) || canvasEl.width || 640;
    const fallbackHeight = Number(canvasEl.getAttribute("height")) || canvasEl.height || Math.round(fallbackWidth / aspectRatio);
    const rect = canvasEl.getBoundingClientRect();
    const cssWidth = Math.max(1, Math.round(canvasEl.clientWidth || rect.width || fallbackWidth));
    const cssHeight = Math.max(1, Math.round(canvasEl.clientHeight || rect.height || cssWidth / Math.max(0.1, aspectRatio) || fallbackHeight));
    const ratio = Math.max(1, Math.min(Number(window.devicePixelRatio) || 1, voxelModeMap().size > VOXEL_MODE_DRAFT_CUBE_LIMIT ? 1 : voxelModeIsHeavy() ? 1.5 : 2));
    const width = Math.max(1, Math.round(cssWidth * ratio));
    const height = Math.max(1, Math.round(cssHeight * ratio));
    if (canvasEl.width === width && canvasEl.height === height) return false;
    canvasEl.width = width;
    canvasEl.height = height;
    return true;
  }
  function resizeVoxelModeCanvasBuffers() {
    const sliceChanged = resizeVoxelModeCanvasBuffer(voxelPaintCanvas, 1);
    const previewChanged = resizeVoxelModeCanvasBuffer(voxelModePreviewCanvas, 16 / 11);
    const webglChanged = resizeVoxelModeCanvasBuffer(voxelModeWebGLCanvas, 16 / 11);
    const viewsChanged = [voxelModeFrontViewCanvas, voxelModeRightViewCanvas, voxelModeTopViewCanvas, voxelModeIsoViewCanvas].map(canvasEl => resizeVoxelModeCanvasBuffer(canvasEl, 4 / 3)).some(Boolean);
    return sliceChanged || previewChanged || webglChanged || viewsChanged;
  }
  function scheduleVoxelModeCanvasRender() {
    if (!voxelModeScreen || voxelModeCanvasResizeFrame) return;
    voxelModeCanvasResizeFrame = requestAnimationFrame(() => {
      voxelModeCanvasResizeFrame = 0;
      if (voxelModeScreen) renderVoxelMode();
    });
  }
  function voxelModeSliceMetrics() {
    const { cols, rows } = voxelModePlaneSize();
    const pad = 20;
    const cell = Math.max(1, Math.min((voxelPaintCanvas.width - pad * 2) / cols, (voxelPaintCanvas.height - pad * 2) / rows));
    const width = cols * cell;
    const height = rows * cell;
    return { cols, rows, cell, x: (voxelPaintCanvas.width - width) / 2, y: (voxelPaintCanvas.height - height) / 2, width, height };
  }
  function voxelModeAnimationOnionItems() {
    const model = voxelModel();
    if (model.animationOnionSkin !== true || voxelModeAnimationPlaying) return [];
    const frames = voxelModeAnimationFrames();
    if (frames.length < 2 || voxelModeAnimationActiveIndex() < 0) return [];
    const opacity = Math.max(0.1, Math.min(Number(model.animationOnionOpacity) || 0.35, 0.8));
    const previousIndex = voxelModeAnimationAdjacentIndex(-1);
    const nextIndex = voxelModeAnimationAdjacentIndex(1);
    const items = [];
    if (previousIndex >= 0 && previousIndex !== voxelModeAnimationActiveIndex()) items.push({ frame: frames[previousIndex], fill: [255, 154, 69], opacity, kind: "previous" });
    if (nextIndex >= 0 && nextIndex !== voxelModeAnimationActiveIndex() && nextIndex !== previousIndex) items.push({ frame: frames[nextIndex], fill: [76, 168, 255], opacity, kind: "next" });
    return items;
  }
  function drawVoxelModeAnimationOnionSlice(metrics) {
    const items = voxelModeAnimationOnionItems();
    if (!items.length) return;
    const model = voxelModel();
    const axes = voxelModePlaneAxes(model.activePlane);
    const slice = Math.round(Number(model.activeSlice) || 0);
    voxelPaintCtx.save();
    items.forEach(item => {
      const cubes = Array.isArray(item.frame?.cubes) ? item.frame.cubes : [];
      cubes.forEach(cube => {
        if (cube[axes.slice] !== slice) return;
        const cell = voxelModeCellFromCoord(cube.x, cube.y, cube.z);
        if (cell.col < 0 || cell.row < 0 || cell.col >= metrics.cols || cell.row >= metrics.rows) return;
        const inset = Math.max(1, Math.floor(metrics.cell * 0.14));
        const x = metrics.x + cell.col * metrics.cell + inset;
        const y = metrics.y + cell.row * metrics.cell + inset;
        const size = Math.max(1, metrics.cell - inset * 2);
        voxelPaintCtx.fillStyle = `rgba(${item.fill[0]}, ${item.fill[1]}, ${item.fill[2]}, ${item.opacity * 0.3})`;
        voxelPaintCtx.fillRect(x, y, size, size);
        voxelPaintCtx.strokeStyle = `rgba(${item.fill[0]}, ${item.fill[1]}, ${item.fill[2]}, ${Math.min(1, item.opacity + 0.2)})`;
        voxelPaintCtx.lineWidth = Math.max(1, Math.floor(metrics.cell / 10));
        voxelPaintCtx.strokeRect(x + 0.5, y + 0.5, Math.max(1, size - 1), Math.max(1, size - 1));
      });
    });
    voxelPaintCtx.restore();
  }
  function voxelModeAnimationSurfaceDescriptors(cubes) {
    const map = new Map((Array.isArray(cubes) ? cubes : []).map(cube => [voxelModeKey(cube.x, cube.y, cube.z), cube]));
    const descriptors = [];
    map.forEach(cube => {
      if (!map.has(voxelModeKey(cube.x, cube.y - 1, cube.z))) descriptors.push({ cube, faceName: "bottom" });
      if (!map.has(voxelModeKey(cube.x, cube.y, cube.z - 1))) descriptors.push({ cube, faceName: "back" });
      if (!map.has(voxelModeKey(cube.x + 1, cube.y, cube.z))) descriptors.push({ cube, faceName: "right" });
      if (!map.has(voxelModeKey(cube.x, cube.y, cube.z + 1))) descriptors.push({ cube, faceName: "front" });
      if (!map.has(voxelModeKey(cube.x - 1, cube.y, cube.z))) descriptors.push({ cube, faceName: "left" });
      if (!map.has(voxelModeKey(cube.x, cube.y + 1, cube.z))) descriptors.push({ cube, faceName: "top" });
    });
    return descriptors;
  }
  function drawVoxelModeAnimationOnionPreview(transform, model, angle, yaw, pitch) {
    const items = voxelModeAnimationOnionItems();
    if (!items.length) return;
    voxelModePreviewCtx.save();
    items.forEach(item => {
      const cubes = Array.isArray(item.frame?.cubes) ? item.frame.cubes : [];
      if (!cubes.length || cubes.length > 12000) return;
      const fill = `rgba(${item.fill[0]}, ${item.fill[1]}, ${item.fill[2]}, ${item.opacity * 0.12})`;
      const stroke = `rgba(${item.fill[0]}, ${item.fill[1]}, ${item.fill[2]}, ${Math.min(1, item.opacity + 0.25)})`;
      voxelModeAnimationSurfaceDescriptors(cubes).map(descriptor => voxelModeCubeFace(descriptor.cube, descriptor.faceName, model, angle)).filter(face => voxelModeNormalDepth(face.normal, yaw, pitch) > 1e-5).sort((a, b) => a.depth - b.depth).forEach(face => drawVoxelModePoly(voxelModePreviewCtx, face.points, fill, transform, { stroke, lineWidth: Math.max(1, transform.scale * 0.75), alpha: 1 }));
    });
    voxelModePreviewCtx.restore();
  }
  function drawVoxelModeGhostSlices(metrics, map) {
    const model = voxelModel();
    if (model.ghostSlices !== true || map.size > 28000) return;
    const axes = voxelModePlaneAxes(model.activePlane);
    const slice = Math.round(Number(model.activeSlice) || 0);
    voxelPaintCtx.save();
    map.forEach(cube => {
      const offset = cube[axes.slice] - slice;
      if (Math.abs(offset) !== 1) return;
      const cell = voxelModeCellFromCoord(cube.x, cube.y, cube.z);
      if (cell.col < 0 || cell.row < 0 || cell.col >= metrics.cols || cell.row >= metrics.rows) return;
      const inset = Math.max(2, Math.floor(metrics.cell * 0.18));
      voxelPaintCtx.globalAlpha = offset < 0 ? 0.18 : 0.28;
      voxelPaintCtx.fillStyle = cube.color;
      voxelPaintCtx.fillRect(metrics.x + cell.col * metrics.cell + inset, metrics.y + cell.row * metrics.cell + inset, Math.max(1, metrics.cell - inset * 2), Math.max(1, metrics.cell - inset * 2));
    });
    voxelPaintCtx.restore();
  }
  function drawVoxelModeShapeOverlay(metrics) {
    if (!voxelModeShapeDrag) return;
    const model = voxelModel();
    const box = ["sphere", "cylinder", "box"].includes(model.tool) ? voxelModeBoxBoundsFromCells(voxelModeShapeDrag.start, voxelModeShapeDrag.end) : voxelModeSelectionBoundsFromCells(voxelModeShapeDrag.start, voxelModeShapeDrag.end);
    const rect = voxelModeSelectionCellRect(box);
    if (!rect) return;
    const x = metrics.x + rect.colMin * metrics.cell;
    const y = metrics.y + rect.rowMin * metrics.cell;
    const w = (rect.colMax - rect.colMin + 1) * metrics.cell;
    const h = (rect.rowMax - rect.rowMin + 1) * metrics.cell;
    voxelPaintCtx.save();
    voxelPaintCtx.strokeStyle = canvasInkColor();
    voxelPaintCtx.lineWidth = Math.max(2, Math.floor(metrics.cell / 7));
    voxelPaintCtx.setLineDash([Math.max(6, Math.floor(metrics.cell / 2)), Math.max(3, Math.floor(metrics.cell / 4))]);
    if (["sphere", "cylinder"].includes(model.tool)) {
      voxelPaintCtx.beginPath();
      voxelPaintCtx.ellipse(x + w / 2, y + h / 2, Math.max(1, w / 2 - 2), Math.max(1, h / 2 - 2), 0, 0, Math.PI * 2);
      voxelPaintCtx.stroke();
    } else {
      voxelPaintCtx.strokeRect(x + 2, y + 2, Math.max(1, w - 4), Math.max(1, h - 4));
    }
    voxelPaintCtx.restore();
  }
  function drawVoxelModeSelectionOverlay(metrics) {
    const rect = voxelModeSelectionCellRect();
    if (!rect) return;
    voxelPaintCtx.save();
    voxelPaintCtx.fillStyle = isDarkTheme() ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.08)";
    voxelPaintCtx.strokeStyle = canvasInkColor();
    voxelPaintCtx.lineWidth = Math.max(2, Math.floor(metrics.cell / 9));
    voxelPaintCtx.setLineDash([Math.max(4, Math.floor(metrics.cell / 3)), Math.max(3, Math.floor(metrics.cell / 4))]);
    if (voxelModeSelectionKeys) {
      voxelModeSelectedCubes().forEach(cube => {
        const cell = voxelModeCellFromCoord(cube.x, cube.y, cube.z);
        if (!cell || cell.col < 0 || cell.row < 0 || cell.col >= metrics.cols || cell.row >= metrics.rows) return;
        const coord = voxelModeCoordFromCell(cell.col, cell.row);
        if (coord.x !== cube.x || coord.y !== cube.y || coord.z !== cube.z) return;
        const x = metrics.x + cell.col * metrics.cell;
        const y = metrics.y + cell.row * metrics.cell;
        voxelPaintCtx.fillRect(x, y, metrics.cell, metrics.cell);
        voxelPaintCtx.strokeRect(x + 1, y + 1, Math.max(1, metrics.cell - 2), Math.max(1, metrics.cell - 2));
      });
    } else {
      const x = metrics.x + rect.colMin * metrics.cell;
      const y = metrics.y + rect.rowMin * metrics.cell;
      const w = (rect.colMax - rect.colMin + 1) * metrics.cell;
      const h = (rect.rowMax - rect.rowMin + 1) * metrics.cell;
      voxelPaintCtx.fillRect(x, y, w, h);
      voxelPaintCtx.strokeRect(x + 1, y + 1, Math.max(1, w - 2), Math.max(1, h - 2));
    }
    voxelPaintCtx.restore();
  }
  function drawVoxelModeSlice() {
    if (!voxelPaintCtx || !voxelPaintCanvas) return;
    const metrics = voxelModeSliceMetrics();
    voxelPaintCtx.imageSmoothingEnabled = false;
    voxelPaintCtx.fillStyle = canvasBackgroundColor();
    voxelPaintCtx.fillRect(0, 0, voxelPaintCanvas.width, voxelPaintCanvas.height);
    voxelPaintCtx.fillStyle = isDarkTheme() ? "#171717" : "#f7f7f7";
    voxelPaintCtx.fillRect(metrics.x, metrics.y, metrics.width, metrics.height);
    const map = voxelModeMap();
    const activePartId = voxelModeSelectedPart()?.id;
    const partHighlightVisible = voxelModeParts().length > 1;
    const fallbackPartId = voxelModeParts()[0]?.id || "part-root";
    drawVoxelModeAnimationOnionSlice(metrics);
    drawVoxelModeGhostSlices(metrics, map);
    if (activePartId && partHighlightVisible) {
      voxelPaintCtx.save();
      voxelPaintCtx.strokeStyle = "rgba(255, 196, 48, 0.95)";
      voxelPaintCtx.lineWidth = Math.max(1.5, Math.floor(metrics.cell / 9));
    }
    for (let row = 0; row < metrics.rows; row++) for (let col = 0; col < metrics.cols; col++) {
      const coord = voxelModeCoordFromCell(col, row);
      const cube = map.get(voxelModeKey(coord.x, coord.y, coord.z));
      if (!cube?.color || !voxelModePartVisible(cube.partId)) continue;
      const x = metrics.x + col * metrics.cell;
      const y = metrics.y + row * metrics.cell;
      voxelPaintCtx.globalAlpha = voxelModePartOpacity(cube.partId);
      voxelPaintCtx.fillStyle = cube.color;
      voxelPaintCtx.fillRect(x, y, metrics.cell, metrics.cell);
      voxelPaintCtx.globalAlpha = 1;
      if (partHighlightVisible && (cube.partId || fallbackPartId) === activePartId) {
        voxelPaintCtx.strokeRect(x + 1, y + 1, Math.max(1, metrics.cell - 2), Math.max(1, metrics.cell - 2));
      }
    }
    if (activePartId && partHighlightVisible) voxelPaintCtx.restore();
    if (voxelModeOriginVisible()) {
      const originCell = voxelModeOriginCell();
      if (originCell.col >= 0 && originCell.row >= 0 && originCell.col < metrics.cols && originCell.row < metrics.rows) {
        const ox = metrics.x + originCell.col * metrics.cell;
        const oy = metrics.y + originCell.row * metrics.cell;
        voxelPaintCtx.save();
        voxelPaintCtx.strokeStyle = canvasInkColor();
        voxelPaintCtx.lineWidth = Math.max(2, Math.floor(metrics.cell / 8));
        voxelPaintCtx.setLineDash([Math.max(3, Math.floor(metrics.cell / 5)), Math.max(3, Math.floor(metrics.cell / 5))]);
        voxelPaintCtx.strokeRect(ox + 3, oy + 3, Math.max(1, metrics.cell - 6), Math.max(1, metrics.cell - 6));
        voxelPaintCtx.setLineDash([]);
        voxelPaintCtx.beginPath();
        voxelPaintCtx.moveTo(ox + metrics.cell / 2, oy + 4);
        voxelPaintCtx.lineTo(ox + metrics.cell / 2, oy + metrics.cell - 4);
        voxelPaintCtx.moveTo(ox + 4, oy + metrics.cell / 2);
        voxelPaintCtx.lineTo(ox + metrics.cell - 4, oy + metrics.cell / 2);
        voxelPaintCtx.stroke();
        voxelPaintCtx.restore();
      }
    }
    if (voxelModel().showGrid !== false && metrics.cell >= 6) {
      voxelPaintCtx.strokeStyle = canvasGridColor(isDarkTheme() ? 0.28 : 0.2);
      voxelPaintCtx.lineWidth = 1;
      voxelPaintCtx.beginPath();
      for (let col = 0; col <= metrics.cols; col++) {
        const x = metrics.x + col * metrics.cell + 0.5;
        voxelPaintCtx.moveTo(x, metrics.y);
        voxelPaintCtx.lineTo(x, metrics.y + metrics.height);
      }
      for (let row = 0; row <= metrics.rows; row++) {
        const y = metrics.y + row * metrics.cell + 0.5;
        voxelPaintCtx.moveTo(metrics.x, y);
        voxelPaintCtx.lineTo(metrics.x + metrics.width, y);
      }
      voxelPaintCtx.stroke();
    }
    voxelPaintCtx.strokeStyle = canvasInkColor();
    voxelPaintCtx.lineWidth = 3;
    voxelPaintCtx.strokeRect(metrics.x + 0.5, metrics.y + 0.5, metrics.width, metrics.height);
    const activeSliceCubeCount = voxelModeSliceCubeCount();
    if (!activeSliceCubeCount && map.size) {
      const boxWidth = Math.min(metrics.width - 24, 250);
      const boxHeight = 58;
      const boxX = metrics.x + (metrics.width - boxWidth) / 2;
      const boxY = metrics.y + 14;
      voxelPaintCtx.save();
      voxelPaintCtx.fillStyle = isDarkTheme() ? "rgba(22, 22, 22, 0.92)" : "rgba(255, 255, 255, 0.94)";
      voxelPaintCtx.strokeStyle = canvasInkColor();
      voxelPaintCtx.lineWidth = 2;
      voxelPaintCtx.fillRect(boxX, boxY, boxWidth, boxHeight);
      voxelPaintCtx.strokeRect(boxX + 0.5, boxY + 0.5, boxWidth - 1, boxHeight - 1);
      voxelPaintCtx.fillStyle = canvasInkColor();
      voxelPaintCtx.textAlign = "center";
      voxelPaintCtx.font = "900 13px system-ui, sans-serif";
      voxelPaintCtx.fillText("Empty slice", boxX + boxWidth / 2, boxY + 22);
      voxelPaintCtx.font = "700 11px system-ui, sans-serif";
      voxelPaintCtx.fillText(`${map.size} cube${map.size === 1 ? " remains" : "s remain"} · use the Filled buttons`, boxX + boxWidth / 2, boxY + 42);
      voxelPaintCtx.restore();
    }
    drawVoxelModeSelectionOverlay(metrics);
    drawVoxelModeShapeOverlay(metrics);
    voxelPaintCtx.fillStyle = canvasInkColor();
    voxelPaintCtx.font = "800 13px system-ui, sans-serif";
    voxelPaintCtx.fillText(`${voxelModeActiveCanvasName()} canvas • ${voxelModel().activePlane.toUpperCase()} ${voxelModeSliceLabel()}`, metrics.x, Math.max(16, metrics.y - 8));
    voxelModeSliceDirtyCells.clear();
    voxelModeSliceRenderState = { key: `${voxelModel().activePlane}:${voxelModel().activeSlice}:${metrics.cols}:${metrics.rows}:${metrics.cell}:${metrics.x}:${metrics.y}:${isDarkTheme()}`, count: activeSliceCubeCount };
  }
  function drawVoxelModeSliceCell(metrics, col, row) {
    if (col < 0 || row < 0 || col >= metrics.cols || row >= metrics.rows) return;
    const model = voxelModel();
    const map = voxelModeMap();
    const coord = voxelModeCoordFromCell(col, row);
    const x = metrics.x + col * metrics.cell;
    const y = metrics.y + row * metrics.cell;
    voxelPaintCtx.fillStyle = isDarkTheme() ? "#171717" : "#f7f7f7";
    voxelPaintCtx.fillRect(x, y, metrics.cell, metrics.cell);
    if (model.ghostSlices === true && map.size <= 28000) {
      const axes = voxelModePlaneAxes(model.activePlane);
      [-1, 1].forEach(offset => {
        const ghostCoord = { ...coord, [axes.slice]: model.activeSlice + offset };
        const ghost = map.get(voxelModeKey(ghostCoord.x, ghostCoord.y, ghostCoord.z));
        if (!ghost?.color) return;
        const inset = Math.max(2, Math.floor(metrics.cell * 0.18));
        voxelPaintCtx.globalAlpha = offset < 0 ? 0.18 : 0.28;
        voxelPaintCtx.fillStyle = ghost.color;
        voxelPaintCtx.fillRect(x + inset, y + inset, Math.max(1, metrics.cell - inset * 2), Math.max(1, metrics.cell - inset * 2));
        voxelPaintCtx.globalAlpha = 1;
      });
    }
    const cube = map.get(voxelModeKey(coord.x, coord.y, coord.z));
    if (cube?.color && voxelModePartVisible(cube.partId)) {
      voxelPaintCtx.globalAlpha = voxelModePartOpacity(cube.partId);
      voxelPaintCtx.fillStyle = cube.color;
      voxelPaintCtx.fillRect(x, y, metrics.cell, metrics.cell);
      voxelPaintCtx.globalAlpha = 1;
      if (voxelModeParts().length > 1 && (cube.partId || voxelModeParts()[0].id) === voxelModeSelectedPart()?.id) {
        voxelPaintCtx.strokeStyle = "rgba(255, 196, 48, 0.95)";
        voxelPaintCtx.lineWidth = Math.max(1.5, Math.floor(metrics.cell / 9));
        voxelPaintCtx.strokeRect(x + 1, y + 1, Math.max(1, metrics.cell - 2), Math.max(1, metrics.cell - 2));
      }
    }
    if (model.showGrid !== false && metrics.cell >= 6) {
      voxelPaintCtx.strokeStyle = canvasGridColor(isDarkTheme() ? 0.28 : 0.2);
      voxelPaintCtx.lineWidth = 1;
      voxelPaintCtx.strokeRect(x + 0.5, y + 0.5, metrics.cell, metrics.cell);
    }
  }
  function drawVoxelModeSliceChanges() {
    if (!voxelModeSliceDirtyCells.size) return;
    const metrics = voxelModeSliceMetrics();
    const key = `${voxelModel().activePlane}:${voxelModel().activeSlice}:${metrics.cols}:${metrics.rows}:${metrics.cell}:${metrics.x}:${metrics.y}:${isDarkTheme()}`;
    const count = voxelModeSliceCubeCount();
    if (!voxelModeSliceRenderState || voxelModeSliceRenderState.key !== key || Boolean(voxelModeSliceRenderState.count) !== Boolean(count) || voxelModeSliceDirtyCells.size > 256) {
      drawVoxelModeSlice();
      return;
    }
    const cells = Array.from(voxelModeSliceDirtyCells, value => value.split(",").map(Number));
    voxelModeSliceDirtyCells.clear();
    cells.forEach(([col, row]) => drawVoxelModeSliceCell(metrics, col, row));
    voxelModeSliceRenderState.count = count;
  }
  function voxelModeCanvasPosition(event) {
    if (!voxelPaintCanvas) return null;
    const rect = voxelPaintCanvas.getBoundingClientRect();
    const scaleX = voxelPaintCanvas.width / Math.max(1, rect.width);
    const scaleY = voxelPaintCanvas.height / Math.max(1, rect.height);
    const x = (event.clientX - rect.left) * scaleX;
    const y = (event.clientY - rect.top) * scaleY;
    const metrics = voxelModeSliceMetrics();
    const col = (x - metrics.x) / metrics.cell;
    const row = (y - metrics.y) / metrics.cell;
    if (col < 0 || row < 0 || col >= metrics.cols || row >= metrics.rows) return null;
    return { col, row };
  }
  function voxelModeCanvasCell(event) {
    const point = voxelModeCanvasPosition(event);
    return point ? { col: Math.floor(point.col), row: Math.floor(point.row) } : null;
  }
  function voxelModeStabilizedStrokeActive() {
    return stabilizeEnabled && ["paint", "erase"].includes(voxelModel().tool);
  }
  function resetVoxelStabilizePointer(event) {
    if (!event) {
      voxelStabilizePointerState = null;
      return null;
    }
    const raw = voxelModeCanvasPosition(event);
    if (!raw) {
      voxelStabilizePointerState = null;
      return null;
    }
    const point = { col: Math.floor(raw.col), row: Math.floor(raw.row) };
    voxelStabilizePointerState = { samples: [raw], point: { ...point }, drawn: { ...point } };
    return point;
  }
  function stabilizedVoxelPointerCell(event, final = false) {
    if (!voxelStabilizePointerState) return resetVoxelStabilizePointer(event);
    const raw = voxelModeCanvasPosition(event);
    if (!raw) return null;
    voxelStabilizePointerState.samples.push(raw);
    if (voxelStabilizePointerState.samples.length > 3) voxelStabilizePointerState.samples.shift();
    let weight = 1;
    let total = 0;
    let col = 0;
    let row = 0;
    voxelStabilizePointerState.samples.forEach(sample => {
      col += sample.col * weight;
      row += sample.row * weight;
      total += weight;
      weight *= 2;
    });
    const averaged = final ? raw : { col: col / total, row: row / total };
    const { cols, rows } = voxelModePlaneSize();
    voxelStabilizePointerState.point = {
      col: stabilizedAxis(averaged.col, voxelStabilizePointerState.point.col, cols - 1),
      row: stabilizedAxis(averaged.row, voxelStabilizePointerState.point.row, rows - 1)
    };
    return voxelStabilizePointerState.point;
  }
  function voxelModeStampSegment(start, end) {
    let col = start.col;
    let row = start.row;
    const deltaCol = Math.abs(end.col - start.col);
    const stepCol = start.col < end.col ? 1 : -1;
    const deltaRow = -Math.abs(end.row - start.row);
    const stepRow = start.row < end.row ? 1 : -1;
    let error = deltaCol + deltaRow;
    let changed = false;
    while (true) {
      changed = voxelModeStampCell(col, row) || changed;
      if (col === end.col && row === end.row) break;
      const twice = 2 * error;
      if (twice >= deltaRow) { error += deltaRow; col += stepCol; }
      if (twice <= deltaCol) { error += deltaCol; row += stepRow; }
    }
    return changed;
  }

  return {
    rememberVoxelModeViewCanvas, updateVoxelModeToolButtons, voxelModeViewName, voxelModeCameraAngles,
    updateVoxelModeViewControls, voxelModeYawAngle, syncVoxelModeTurntableAngle, setVoxelModeCamera,
    orbitVoxelModeCamera, resetVoxelModeCamera, renderVoxelModeCameraViews, saveVoxelModeCameraView,
    loadVoxelModeCameraView, deleteVoxelModeCameraView, focusVoxelModeSelection, renderVoxelModePalette,
    syncVoxelModeControls, resizeVoxelModeCanvasBuffers, scheduleVoxelModeCanvasRender,
    drawVoxelModeAnimationOnionPreview, drawVoxelModeSlice, drawVoxelModeSliceChanges, voxelModeCanvasCell,
    voxelModeStabilizedStrokeActive, resetVoxelStabilizePointer, stabilizedVoxelPointerCell,
    voxelModeStampSegment
  };
})();
