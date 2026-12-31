const {
  renderPlayVoxelPoseChoices, renderPlayVoxelActorChoices, renderPlayVoxelLibrary, capturePlayVoxelAsset,
  importPlayVoxelParts, deletePlayVoxelAsset, renderPlayPanel, updateSelectedPlayLayer, compositedFrameCanvas,
  frameCanvas, isSceneArtLayer, pixelGridHasPaint, layerPlayablePixels, playSpriteSource, playSpriteMetrics,
  currentActorFrameIndex, playActorMetrics, playObjectMetrics, playScale, playPhysics, playObjectSnap,
  snapPlayCoordinate, playVoxelPropMetrics, playComponentNavigationContext, playPropRect, playActorRect,
  rectsOverlap, playPropOpen, playComponentCollected, solidPlayProps, playCanvasPoint, pickPlayProp,
  renderPlayPropDialogueOptions, syncSelectedPlayPropControls, syncPlayCanvasSize, drawPlayPreview
} = (() => {
  // Play mode
  function renderPlayVoxelPoseChoices(requested = "") {
    const asset = state.playMode.voxelAssets.find(item => item.id === playVoxelAssetSelect?.value);
    window.PixelBugPlayVoxelControls.renderPoses(playVoxelPoseSelect, asset, requested);
  }
  function renderPlayVoxelActorChoices() {
    window.PixelBugPlayVoxelControls.renderActor({ assetSelect: playVoxelActorSelect, idleSelect: playVoxelIdleSelect, walkSelect: playVoxelWalkSelect, jumpSelect: playVoxelJumpSelect }, state.playMode.voxelAssets, state.playMode);
  }
  function renderPlayVoxelLibrary() {
    syncVoxelModelFromMap();
    window.PixelBugPlayVoxelControls.renderParts(playVoxelPartSelect, voxelModel().parts || [], voxelModel().cubes || []);
    window.PixelBugPlayVoxelControls.renderLibrary({ assetSelect: playVoxelAssetSelect, librarySelect: playVoxelLibrarySelect, nameInput: playVoxelNameInput, updateBtn: playVoxelUpdateBtn, deleteBtn: playVoxelDeleteBtn, poseSelect: playVoxelPoseSelect, summary: playVoxelLibrarySummary }, state.playMode.voxelAssets, state.playMode.props[selectedPlayProp]);
    renderPlayVoxelActorChoices();
    renderPlayVoxelWorldControls();
    window.PixelBugPlayVoxelControls.renderBackground(playVoxelBackgroundSelect, playVoxelBackgroundYawSelect, state.playMode.voxelAssets, state.playMode);
  }
  function capturePlayVoxelAsset(replaceSelected = false) {
    // Synchronize voxels
    syncVoxelModelFromMap();
    const target = replaceSelected ? state.playMode.voxelAssets.find(item => item.id === playVoxelAssetSelect?.value) : null;
    if (replaceSelected && !target) return setStatus("Choose a voxel asset to update first.");
    if (!target && state.playMode.voxelAssets.length >= 32) return setStatus("Voxel library limit is 32 assets.");
    const name = String(playVoxelNameInput?.value || target?.name || `Voxel ${state.playMode.voxelAssets.length + 1}`).trim().slice(0, 48);
    const id = target?.id || `voxel-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    let asset;
    try {
      asset = window.PixelBugPlayVoxelPartImport.capture(voxelModel(), id, name, window.PixelBugPlayVoxelBaking, window.PixelBugPlayVoxelAssets,
        { readPose: () => clone(voxelModeCurrentPoseSnapshot()), applyPose: pose => voxelModeApplyPoseSnapshot(pose), transformPoint: (cube, point) => voxelModeCubeTransformPoint(cube, point, true), maxCubes: window.PixelBugPlayVoxelAssets.MAX_CUBES }, state.playMode.voxelAssets);
    } catch (error) { setStatus(`Unable to import voxel: ${error.message}`); return; }
    pushHistory();
    if (target) state.playMode.voxelAssets.splice(state.playMode.voxelAssets.indexOf(target), 1, asset);
    else state.playMode.voxelAssets.push(asset);
    renderPlayVoxelLibrary();
    playVoxelAssetSelect.value = asset.id;
    if (playVoxelLibrarySelect) playVoxelLibrarySelect.value = asset.id;
    renderPlayVoxelPoseChoices();
    if (playVoxelNameInput) playVoxelNameInput.value = asset.name;
    renderPlayPropList();
    drawPlayScene();
    saveLocal();
    setStatus(`${replaceSelected ? "Updated" : "Saved"} voxel asset “${name}”. ${asset.detailStep > 1 ? `Imported at 1/${asset.detailStep} source detail for smooth playback. ` : ""}${replaceSelected ? "All placed copies use the new model." : "Place it or duplicate the selected object to reuse it."}`);
  }
  function importPlayVoxelParts(all = false) {
    syncVoxelModelFromMap();
    const source = voxelModel();
    let assets;
    try {
      assets = window.PixelBugPlayVoxelPartImport.create(source, window.PixelBugPlayVoxelPartImport.targets(source, playVoxelPartSelect?.value || "", all), window.PixelBugPlayVoxelBaking, window.PixelBugPlayVoxelAssets,
        { readPose: () => clone(voxelModeCurrentPoseSnapshot()), applyPose: pose => voxelModeApplyPoseSnapshot(pose), transformPoint: (cube, point) => voxelModeCubeTransformPoint(cube, point, true), maxCubes: window.PixelBugPlayVoxelAssets.MAX_CUBES }, 32, state.playMode.voxelAssets);
    } catch (error) { setStatus(`Voxel parts import: ${error.message}`); return; }
    pushHistory(); state.playMode.voxelAssets.push(...assets); renderPlayVoxelLibrary();
    playVoxelAssetSelect.value = assets[0].id; playVoxelLibrarySelect.value = assets[0].id;
    renderPlayVoxelPoseChoices(); drawPlayScene(); saveLocal();
    setStatus(`Imported ${assets.length} individual voxel part${assets.length === 1 ? "" : "s"}. ${assets.some(asset => asset.detailStep > 1) ? "Large parts were optimized for smooth playback. " : ""}Place them from the library.`);
  }
  function deletePlayVoxelAsset() {
    const id = playVoxelAssetSelect?.value;
    const asset = state.playMode.voxelAssets.find(item => item.id === id);
    if (!asset || !window.confirm(`Delete voxel asset “${asset.name}”? Its placed copies will revert to their 2D sprite frames.`)) return;
    pushHistory();
    state.playMode.voxelAssets = state.playMode.voxelAssets.filter(item => item.id !== id);
    [state.playMode, ...(state.playMode.scenes || [])].forEach(scene => (scene.props || []).forEach(prop => { if (prop.voxelAssetId === id) prop.voxelAssetId = ""; }));
    if (state.playMode.voxelActorAssetId === id) state.playMode.voxelActorAssetId = "";
    if (state.playMode.voxelBackgroundAssetId === id) state.playMode.voxelBackgroundAssetId = "";
    (state.playMode.scenes || []).forEach(scene => { if (scene.voxelBackgroundAssetId === id) scene.voxelBackgroundAssetId = ""; });
    renderPlayVoxelLibrary(); renderPlayPropList(); drawPlayScene(); saveLocal();
    setStatus(`Deleted voxel asset “${asset.name}”.`);
  }
  function renderPlayPanel() {
    renderPlayVoxelLibrary();
    playCustomAssetImports?.renderLibrary();
    if (!playCanvas) return;
    const selects = [playIdleFrameSelect, playWalkFrameSelect, playJumpFrameSelect, playPropFrameSelect, playRunFrameSelect, playRiseFrameSelect, playFallFrameSelect].filter(Boolean);
    selects.forEach(select => {
      const current = select.value;
      select.innerHTML = "";
      if ([playRunFrameSelect, playRiseFrameSelect, playFallFrameSelect].includes(select)) {
        const fallback = document.createElement("option"); fallback.value = ""; fallback.textContent = "Use base animation"; select.appendChild(fallback);
      }
      state.frames.forEach((_f, index) => {
        const option = document.createElement("option");
        option.value = String(index);
        option.textContent = `Frame ${index + 1}`;
        select.appendChild(option);
      });
      select.value = current && Number(current) < state.frames.length ? current : "0";
    });
    if (playBackgroundFrameSelect) {
      const current = String(state.playMode.backgroundFrame ?? -1);
      playBackgroundFrameSelect.innerHTML = '<option value="-1">None</option>';
      state.frames.forEach((_f, index) => {
        const option = document.createElement("option");
        option.value = String(index);
        option.textContent = `Frame ${index + 1}`;
        playBackgroundFrameSelect.appendChild(option);
      });
      playBackgroundFrameSelect.value = Number(current) >= -1 && Number(current) < state.frames.length ? current : "-1";
    }
    if (playLayerFrameSelect) {
      const selectedLayer = state.playMode.visualLayers?.[selectedPlayLayer] || defaultPlayVisualLayers()[0];
      const current = String(selectedLayer.frame ?? -1);
      playLayerFrameSelect.innerHTML = '<option value="-1">None</option>';
      state.frames.forEach((_f, index) => {
        const option = document.createElement("option");
        option.value = String(index);
        option.textContent = `Frame ${index + 1}`;
        playLayerFrameSelect.appendChild(option);
      });
      playLayerFrameSelect.value = Number(current) >= -1 && Number(current) < state.frames.length ? current : "-1";
    }
    playIdleFrameSelect.value = String(state.playMode.idleFrame || 0);
    playWalkFrameSelect.value = String(state.playMode.walkFrame || 0);
    playJumpFrameSelect.value = String(state.playMode.jumpFrame || 0);
    for (const [element, key] of [[playRunFrameSelect, "runFrame"], [playRiseFrameSelect, "riseFrame"], [playFallFrameSelect, "fallFrame"]]) {
      if (element) element.value = state.playMode[key] == null ? "" : String(state.playMode[key]);
    }
    if (playIdleClipInput) playIdleClipInput.value = state.playMode.idleClip || "";
    if (playRunClipInput) playRunClipInput.value = state.playMode.runClip || "";
    for (const [element, key] of [[playLeftClipInput, "leftClip"], [playRightClipInput, "rightClip"], [playUpClipInput, "upClip"], [playDownClipInput, "downClip"]]) {
      if (element) element.value = state.playMode[key] || "";
    }
    if (playClipTicksInput) playClipTicksInput.value = String(state.playMode.clipFrameTicks || 8);
    window.PixelBugPlayAnimationEditor.show(playExtraAnimationInputs,state.playMode);
    playAnimationTimeline?.render();
    playPropFrameSelect.value = String(Math.min(Number(playPropFrameSelect.value) || state.activeFrame, state.frames.length - 1));
    if (playSceneWidthInput) playSceneWidthInput.value = String(state.playMode.sceneWidth || 640);
    if (playSceneHeightInput) playSceneHeightInput.value = String(state.playMode.sceneHeight || 360);
    if (playGroundYInput) playGroundYInput.value = String(state.playMode.groundY || 300);
    if (playWorldWidthInput) playWorldWidthInput.value = String(state.playMode.worldWidth || Math.max(1600, state.playMode.sceneWidth || 640));
    if (playActorScaleInput) playActorScaleInput.value = String(playScale());
    if (playBackgroundScaleSelect) playBackgroundScaleSelect.value = state.playMode.backgroundScale || "cover";
    if (playGridOverBgInput) playGridOverBgInput.checked = state.playMode.showGridOverlay !== false;
    if (playCameraFollowInput) playCameraFollowInput.checked = state.playMode.cameraFollow !== false;
    if (playAutoScrollInput) playAutoScrollInput.checked = state.playMode.autoScroll === true;
    if (playScrollSpeedInput) playScrollSpeedInput.value = String(state.playMode.scrollSpeed ?? 1.25);
    if (playMoveSpeedInput) playMoveSpeedInput.value = String(state.playMode.moveSpeed ?? 3);
    if (playAccelerationInput) playAccelerationInput.value = String(state.playMode.acceleration ?? 0);
    if (playFrictionInput) playFrictionInput.value = String(state.playMode.friction ?? 0);
    if (playVariableJumpInput) playVariableJumpInput.checked = state.playMode.variableJump === true;
    if (playJumpStrengthInput) playJumpStrengthInput.value = String(state.playMode.jumpStrength ?? 8);
    if (playGravityInput) playGravityInput.value = String(state.playMode.gravity ?? 0.45);
    if (playObjectSnapSelect) playObjectSnapSelect.value = String(playObjectSnap());
    syncSelectedPlayLayerControls();
    renderPlaySceneManager();
    renderPlayLayerList();
    renderPlayPropList();
    renderDialogueCharacters();
    renderPlayPropDialogueOptions();
    renderDialogueControls();
    renderPlayVoxelWorldControls();
    updatePlayRuntimeInspector(true);
    window.PixelBugPlayGuide?.render?.();
    if (playRunning) setPlayAuthoringLocked(true);
  }
  function renderPlayLayerList() {
    if (!playLayerList) return;
    playLayerList.innerHTML = "";
    (state.playMode.visualLayers || []).forEach((layer, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "play-layer-item" + (index === selectedPlayLayer ? " active" : "");
      button.setAttribute("aria-pressed", String(index === selectedPlayLayer));
      const frameLabel = layer.frame >= 0 ? `Frame ${layer.frame + 1}` : "None";
      button.setAttribute("aria-label", `${layer.name || `Layer ${index + 1}`} visual layer, ${frameLabel}, ${layer.visible === false ? "hidden" : "visible"}, ${layer.repeatX === false ? "fixed" : "repeating"}, parallax ${Number(layer.parallax).toFixed(2)}`);
      const nameEl = document.createElement("strong");
      nameEl.textContent = layer.name || `Layer ${index + 1}`;
      const visibleEl = document.createElement("span");
      visibleEl.textContent = layer.visible === false ? "Hidden" : "Visible";
      const metaEl = document.createElement("span");
      metaEl.className = "play-layer-meta";
      metaEl.textContent = `${frameLabel} · ${layer.repeatX === false ? "fixed" : "repeats"} · ${Number(layer.parallax).toFixed(2)}x`;
      button.append(nameEl, visibleEl, metaEl);
      button.onclick = () => {
        selectedPlayLayer = index;
        renderPlayPanel();
        drawPlayScene();
      };
      playLayerList.appendChild(button);
    });
  }
  function syncSelectedPlayLayerControls() {
    const layer = state.playMode.visualLayers?.[selectedPlayLayer];
    if (!layer) return;
    if (playLayerFrameSelect) playLayerFrameSelect.value = String(layer.frame ?? -1);
    if (playLayerScaleInput) playLayerScaleInput.value = String(layer.scale ?? 3);
    if (playLayerParallaxInput) playLayerParallaxInput.value = String(layer.parallax ?? 0.45);
    if (playLayerYInput) playLayerYInput.value = String(layer.y ?? 0);
    if (playLayerOpacityInput) playLayerOpacityInput.value = String(layer.opacity ?? 1);
    if (playLayerRepeatInput) playLayerRepeatInput.checked = layer.repeatX !== false;
    if (playLayerVisibleInput) playLayerVisibleInput.checked = layer.visible !== false;
  }
  function updateSelectedPlayLayer() {
    const layer = state.playMode.visualLayers?.[selectedPlayLayer];
    if (!layer) return;
    const frameValue = Number(playLayerFrameSelect?.value);
    layer.frame = Number.isFinite(frameValue) ? Math.max(-1, Math.min(frameValue, state.frames.length - 1)) : -1;
    layer.scale = clampFiniteNumber(playLayerScaleInput?.value, layer.scale ?? 3, 0.5, 32);
    layer.parallax = clampFiniteNumber(playLayerParallaxInput?.value, 0, -4, 4);
    layer.y = clampFiniteNumber(playLayerYInput?.value, layer.y ?? 0, -1024, 2160);
    layer.opacity = Math.max(0, Math.min(Number(playLayerOpacityInput?.value ?? layer.opacity ?? 1), 1));
    layer.repeatX = playLayerRepeatInput ? playLayerRepeatInput.checked : layer.repeatX !== false;
    layer.visible = playLayerVisibleInput ? playLayerVisibleInput.checked : layer.visible !== false;
    state.playMode.visualLayers[selectedPlayLayer] = clampPlayLayer(layer, selectedPlayLayer);
    renderPlayLayerList();
    drawPlayScene();
    saveLocal();
  }
  function compositedFrameCanvas(index = state.activeFrame) {
    const safeIndex = Math.max(0, Math.min(index, state.frames.length - 1));
    const frameData = state.frames[safeIndex];
    const signature = activeFrameSignature(safeIndex);
    const cached = compositedFrameCanvasCache.get(safeIndex);
    if (cached && cached.frameData === frameData && cached.signature === signature) return cached.canvas;
    const canvasFrame = document.createElement("canvas");
    canvasFrame.width = projectWidth();
    canvasFrame.height = projectHeight();
    const cctx = canvasFrame.getContext("2d", { alpha: true });
    cctx.imageSmoothingEnabled = false;
    drawCompositedFrame(frameData, 1, cctx);
    compositedFrameCanvasCache.set(safeIndex, { frameData, signature, canvas: canvasFrame });
    return canvasFrame;
  }
  function frameCanvas(index) {
    const safeIndex = Math.max(0, Math.min(index, state.frames.length - 1));
    const cached = playFrameCanvasCache.get(safeIndex);
    const source = compositedFrameCanvas(safeIndex);
    if (cached && cached.source === source) return cached.canvas;
    playFrameCanvasCache.set(safeIndex, { source, canvas: source });
    return source;
  }
  // Sprite bounds
  function layerGroupName(groupId) {
    if (!groupId) return "";
    return String((state.layerGroups || []).find(group => group.id === groupId)?.name || "");
  }
  function playLayerNameText(projectLayer) {
    return `${projectLayer?.name || ""} ${layerGroupName(projectLayer?.groupId)}`.toLowerCase();
  }
  function isSceneArtLayer(projectLayer) {
    if (!projectLayer || projectLayer.isBackground === true || projectLayer.playRole === "background" || projectLayer.role === "background") return true;
    const text = playLayerNameText(projectLayer);
    return /(^|\b)(bg|background|backdrop|sky|scenery|parallax|terrain|landscape)(\b|$)/i.test(text);
  }
  function pixelGridHasPaint(pixels) {
    return pixelPaintTracker.hasPaint(pixels);
  }
  function layerPlayablePixels(projectLayer, frameIndex = null, layerIndex = null) {
    if (projectLayer && Number(projectLayer.linkedFrame) >= 0 && Number(projectLayer.linkedLayer) >= 0) {
      if (!Number.isInteger(frameIndex) || !Number.isInteger(layerIndex)) {
        for (let fi = 0; fi < state.frames.length && !Number.isInteger(frameIndex); fi++) {
          const li = state.frames[fi].layers.indexOf(projectLayer);
          if (li >= 0) { frameIndex = fi; layerIndex = li; }
        }
      }
      projectLayer = resolveLinkedLayer(projectLayer, Number.isInteger(frameIndex) ? frameIndex : state.activeFrame, Number.isInteger(layerIndex) ? layerIndex : state.activeLayer);
    }
    const pixels = Array.isArray(projectLayer?.pixels) ? projectLayer.pixels : null;
    if (pixelGridHasPaint(pixels)) return pixels;
    const sourcePixels = Array.isArray(projectLayer?.sourcePixels) ? projectLayer.sourcePixels : null;
    if (!pixelGridHasPaint(sourcePixels)) return pixels || sourcePixels || blankPixels(projectWidth(), projectHeight());
    const sourceHeight = sourcePixels.length || 0;
    const sourceWidth = sourcePixels[0]?.length || sourceHeight;
    if (sourceWidth === projectWidth() && sourceHeight === projectHeight()) return sourcePixels;
    return resamplePixels(sourcePixels, projectWidth(), projectHeight());
  }
  function layerActorPixels(projectLayer) {
    const pixels = Array.isArray(projectLayer?.pixels) ? projectLayer.pixels : null;
    const sourcePixels = Array.isArray(projectLayer?.sourcePixels) ? projectLayer.sourcePixels : null;
    if (pixelGridHasPaint(sourcePixels)) {
      const sourceHeight = sourcePixels.length || 0;
      const sourceWidth = sourcePixels[0]?.length || sourceHeight;
      const currentHeight = pixels?.length || projectHeight();
      const currentWidth = pixels?.[0]?.length || projectWidth();
      if (sourceWidth > 0 && sourceHeight > 0 && (sourceWidth < currentWidth || sourceHeight < currentHeight)) return sourcePixels;
    }
    return layerPlayablePixels(projectLayer);
  }
  function layerHasPixels(projectLayer) { return pixelGridHasPaint(layerPlayablePixels(projectLayer)); }
  function layerHasActorPixels(projectLayer) { return pixelGridHasPaint(layerActorPixels(projectLayer)); }
  function mergePixelBounds(bounds, x, y) {
    if (!bounds) return { x0: x, y0: y, x1: x + 1, y1: y + 1 };
    bounds.x0 = Math.min(bounds.x0, x);
    bounds.y0 = Math.min(bounds.y0, y);
    bounds.x1 = Math.max(bounds.x1, x + 1);
    bounds.y1 = Math.max(bounds.y1, y + 1);
    return bounds;
  }
  function layerPixelBounds(projectLayer, bounds = null, actorOnly = false) {
    const pixels = actorOnly ? layerActorPixels(projectLayer) : layerPlayablePixels(projectLayer);
    if (!Array.isArray(pixels)) return bounds;
    for (let y = 0; y < pixels.length; y++) for (let x = 0; x < (pixels[y]?.length || 0); x++) if (pixels[y][x]) bounds = mergePixelBounds(bounds, x, y);
    return bounds;
  }
  function playSpriteLayers(frameData, actorOnly = false) {
    return window.PixelBugPlaySpriteLayerPolicy.selectLayers(frameData, actorOnly, {
      nameText: playLayerNameText, hasActorPixels: layerHasActorPixels, isSceneArtLayer
    });
  }
  function playSpriteSource(index, actorOnly = false) {
    const safeIndex = Math.max(0, Math.min(Number(index) || 0, state.frames.length - 1));
    const key = `${safeIndex}:${actorOnly ? 1 : 0}:${activeFrameSignature(safeIndex)}`;
    const cached = playSpriteCanvasCache.get(key);
    if (cached) return cached;
    const frameData = state.frames[safeIndex];
    const layers = playSpriteLayers(frameData, actorOnly);
    const layerPixels = layers.map(projectLayer => ({ projectLayer, pixels: actorOnly ? layerActorPixels(projectLayer) : layerPlayablePixels(projectLayer) }));
    const source = document.createElement("canvas");
    source.width = actorOnly ? Math.max(1, ...layerPixels.map(item => item.pixels?.[0]?.length || 1)) : projectWidth();
    source.height = actorOnly ? Math.max(1, ...layerPixels.map(item => item.pixels?.length || 1)) : projectHeight();
    const sourceCtx = source.getContext("2d", { alpha: true });
    sourceCtx.imageSmoothingEnabled = false;
    let bounds = null;
    layerPixels.forEach(({ projectLayer, pixels }) => {
      bounds = layerPixelBounds(projectLayer, bounds, actorOnly);
      sourceCtx.globalCompositeOperation = normalizeBlendMode(projectLayer.blendMode);
      drawPixelGrid(pixels, Number(projectLayer.opacity ?? 1), sourceCtx);
    });
    sourceCtx.globalCompositeOperation = "source-over";
    const result = { canvas: source, bounds };
    playSpriteCanvasCache.set(key, result);
    return result;
  }
  function playActorDisplayFactor(sw, sh) {
    const largest = Math.max(1, sw, sh);
    if (largest <= 64) return 1;
    const sceneHeight = playCanvas?.height || Number(state.playMode?.sceneHeight) || 360;
    const target = Math.max(32, Math.min(64, Math.round(sceneHeight * 0.16)));
    return Math.min(1, target / largest);
  }
  function playSpriteMetrics(index, scale = playScale(), actorOnly = false) {
    const source = playSpriteSource(index, actorOnly);
    const bounds = source.bounds || { x0: 0, y0: 0, x1: Math.max(1, source.canvas.width || projectWidth()), y1: Math.max(1, source.canvas.height || projectHeight()) };
    const sw = Math.max(1, bounds.x1 - bounds.x0);
    const sh = Math.max(1, bounds.y1 - bounds.y0);
    const spriteScale = Math.max(0.5, Math.min(Number(scale) || 1, 32));
    const displayFactor = actorOnly ? playActorDisplayFactor(sw, sh) : 1;
    return { canvas: source.canvas, sx: bounds.x0, sy: bounds.y0, sw, sh, scaleFactor: displayFactor, w: Math.max(1, Math.round(sw * spriteScale * displayFactor)), h: Math.max(1, Math.round(sh * spriteScale * displayFactor)) };
  }
  function currentActorFrameIndex() {
    const index = window.PixelBugPlayRuntimeCore.animatedFrame(playActor, state.playMode, playTick);
    return Math.max(0, Math.min(Number(index) || 0, state.frames.length - 1));
  }
  function playActorMetrics(frameIndex = state.playMode.idleFrame, poseField = "voxelIdlePoseId") {
    const id = state.playMode.voxelActorAssetId;
    if (id) {
      const metrics = window.PixelBugPlayVoxelAssets.metrics(state.playMode.voxelAssets, { voxelAssetId: id, voxelPoseId: window.PixelBugPlayVoxelAssets.selectActorPose(state.playMode, poseField, playRunning ? playTick : 0), scale: playScale(), voxelYaw: 0 }, document);
      if (metrics) return { ...metrics, sx: 0, sy: 0, sw: metrics.canvas.width, sh: metrics.canvas.height };
    }
    return playSpriteMetrics(frameIndex, playScale(), true);
  }
  function playObjectMetrics(frameIndex, scale) { return playSpriteMetrics(frameIndex, scale, false); }
  function playScale() { return Math.max(0.5, Math.min(Number(state.playMode.actorScale) || 3, 32)); }
  function playPhysics() { return window.PixelBugPlayRuntimeCore.physics(state.playMode); }
  function playObjectSnap() { return [1, 4, 8, 16, 32].includes(Number(state.playMode.objectSnap)) ? Number(state.playMode.objectSnap) : 1; }
  function snapPlayCoordinate(value) { const snap = playObjectSnap(); return Math.round((Number(value) || 0) / snap) * snap; }
  function playVoxelPropMetrics(prop) {
    return window.PixelBugPlayVoxelAssets.metrics(state.playMode.voxelAssets || [], prop, document);
  }
  function playComponentNavigationContext(prop) {
    return window.PixelBugPlayComponentObstacles.context(state.playMode.props,prop,item=>{
      const s=Math.max(1,Math.min(Number(item.scale)||playScale(),16));
      return playVoxelPropMetrics(item)||playObjectMetrics(Number(item.frame)||0,s);
    },playWorldWidth(),playCanvas.height,
      Math.max(32,Math.min(Number(state.playMode.groundY)||playCanvas.height-48,playCanvas.height-8)),playPropOpen);
  }
  function playPropRect(prop) {
    const scale = Math.max(1, Math.min(Number(prop.scale) || playScale(), 16));
    const metrics = playVoxelPropMetrics(prop) || playObjectMetrics(Number(prop.frame) || 0, scale);
    const pos = window.PixelBugPlayComponentMotion.position(prop, playRunning ? playTick : 0, playWorldWidth(),
      playRunning ? { actorX:playActor.x + playActorMetrics().w / 2, actorY:playActor.y,
        ...playComponentNavigationContext(prop) } : {});
    return { x: pos.x, y: pos.y, w: metrics.w, h: metrics.h };
  }
  function playActorRect(x = playActor.x, y = playActor.y) {
    const metrics = playActorMetrics();
    return { x, y, w: metrics.w, h: metrics.h };
  }
  function rectsOverlap(a, b) {
    return window.PixelBugPlayRuntimeCore.rectsOverlap(a, b);
  }
  function playPropOpen(prop) {
    const variable = String(prop?.openVariable || "");
    if (!variable) return false;
    const value = String(state.playMode?.nodeEditor?.runtime?.variables?.[variable] ?? state.playMode?.variables?.[variable] ?? "").toLowerCase();
    return ["yes", "true", "open", "1"].includes(value);
  }
  function playComponentCollected(prop) { return window.PixelBugPlayGameplayComponents.collected(prop, state.playMode?.nodeEditor?.runtime?.inventory || state.playMode.inventory); }
  function solidPlayProps() { return state.playMode.props.filter(prop => prop.solid !== false && !prop.targetSceneId && !playPropOpen(prop) && !playComponentCollected(prop)); }
  function playCanvasPoint(e) {
    const rect = playCanvas.getBoundingClientRect();
    return { x: Math.round((e.clientX - rect.left) * (playCanvas.width / rect.width)), y: Math.round((e.clientY - rect.top) * (playCanvas.height / rect.height)) };
  }
  function pickPlayProp(x, y) {
    const rect = playCanvas.getBoundingClientRect();
    const tolerance = Math.max(6, Math.round(10 * (playCanvas.width / Math.max(1, rect.width))));
    for (let i = state.playMode.props.length - 1; i >= 0; i--) {
      const r = playPropRect(state.playMode.props[i]);
      const sx = screenX(r.x);
      if (x >= sx - tolerance && x <= sx + r.w + tolerance && y >= r.y - tolerance && y <= r.y + r.h + tolerance) return i;
    }
    return -1;
  }
  function renderPlayPropDialogueOptions() {
    if (!playPropDialogueSelect) return;
    const current = playPropDialogueSelect.value || "";
    playPropDialogueSelect.innerHTML = "";
    const none = document.createElement("option");
    none.value = "";
    none.textContent = "No interaction";
    playPropDialogueSelect.appendChild(none);
    interactionDialogueCharacters().forEach(character => {
      const option = document.createElement("option");
      option.value = character.id;
      option.textContent = `${character.name} → line ${(Number(character.startLine) || 0) + 1}`;
      playPropDialogueSelect.appendChild(option);
    });
    playPropDialogueSelect.value = Array.from(playPropDialogueSelect.options).some(option => option.value === current) ? current : "";
  }
  function syncSelectedPlayPropControls() {
    const prop = state.playMode.props[selectedPlayProp];
    renderPlayPropDialogueOptions();
    if (!prop) return;
    playPropFrameSelect.value = String(prop.frame);
    if (playVoxelAssetSelect) playVoxelAssetSelect.value = prop.voxelAssetId || "";
    if (playVoxelYawSelect) playVoxelYawSelect.value = String(prop.voxelYaw || 0);
    renderPlayVoxelPoseChoices(prop.voxelPoseId || "");
    playPropXInput.value = String(Math.round(prop.x));
    playPropYInput.value = String(Math.round(prop.y));
    if (playPropScaleInput) playPropScaleInput.value = String(prop.scale || playScale());
    if (playPropSolidInput) playPropSolidInput.checked = prop.solid !== false;
    if (playPropDepthSelect) playPropDepthSelect.value = prop.voxelInFront === true ? "front" : "back";
    if (playPropDialogueSelect) playPropDialogueSelect.value = prop.dialogueCharacterId || "";
    if (playPropTriggerInput) playPropTriggerInput.value = prop.nodeTriggerId || `prop-${selectedPlayProp + 1}`;
    if (playPropOpenVariableInput) playPropOpenVariableInput.value = prop.openVariable || "";
    if (playPropTargetSceneSelect) playPropTargetSceneSelect.value = prop.targetSceneId || "";
    if (playPropTargetXInput) playPropTargetXInput.value = prop.targetX == null ? "" : String(Math.round(prop.targetX));
    if (playPropTargetYInput) playPropTargetYInput.value = prop.targetY == null ? "" : String(Math.round(prop.targetY));
    if (playPropPrefabSelect) playPropPrefabSelect.value = prop.prefabId || "";
  }
  function syncPlayCanvasSize() {
    const { width, height } = window.PixelBugPlayViewportController.dimensions(state.playMode);
    if (playCanvas.width !== width) playCanvas.width = width;
    if (playCanvas.height !== height) playCanvas.height = height;
    const previewRatio = String(width / Math.max(1, height));
    if (playCanvas.style.getPropertyValue("--play-preview-ratio") !== previewRatio) playCanvas.style.setProperty("--play-preview-ratio", previewRatio);
  }
  function drawPlayPreview() {
    if (!playCtx || playRunning) return;
    drawPlayScene();
  }

  return {
    renderPlayVoxelPoseChoices, renderPlayVoxelActorChoices, renderPlayVoxelLibrary, capturePlayVoxelAsset,
    importPlayVoxelParts, deletePlayVoxelAsset, renderPlayPanel, updateSelectedPlayLayer, compositedFrameCanvas,
    frameCanvas, isSceneArtLayer, pixelGridHasPaint, layerPlayablePixels, playSpriteSource, playSpriteMetrics,
    currentActorFrameIndex, playActorMetrics, playObjectMetrics, playScale, playPhysics, playObjectSnap,
    snapPlayCoordinate, playVoxelPropMetrics, playComponentNavigationContext, playPropRect, playActorRect,
    rectsOverlap, playPropOpen, playComponentCollected, solidPlayProps, playCanvasPoint, pickPlayProp,
    renderPlayPropDialogueOptions, syncSelectedPlayPropControls, syncPlayCanvasSize, drawPlayPreview
  };
})();
