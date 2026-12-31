const {
  buildTinyGamePayload, buildTinyGameHtml, validatePlayGame, exportTinyPlayGame
} = (() => {
  // Game export
  function playFrameDataUrl(index) {
    const source = frameCanvas(index);
    const out = document.createElement("canvas");
    out.width = source.width;
    out.height = source.height;
    const outCtx = out.getContext("2d", { alpha: true });
    outCtx.imageSmoothingEnabled = false;
    outCtx.drawImage(source, 0, 0);
    return out.toDataURL("image/png");
  }
  function playSpriteDataRecord(index, actorOnly = false) {
    const source = playSpriteSource(index, actorOnly);
    const metrics = playSpriteMetrics(index, 1, actorOnly);
    const crop = document.createElement("canvas");
    crop.width = metrics.sw;
    crop.height = metrics.sh;
    const cropCtx = crop.getContext("2d", { alpha: true });
    cropCtx.imageSmoothingEnabled = false;
    cropCtx.drawImage(source.canvas, metrics.sx, metrics.sy, metrics.sw, metrics.sh, 0, 0, metrics.sw, metrics.sh);
    return { dataUrl: crop.toDataURL("image/png"), sx: 0, sy: 0, sw: metrics.sw, sh: metrics.sh, scaleFactor: metrics.scaleFactor };
  }
  // Export sync
  function syncPlayModeControlsForExport() {
    if (!state.playMode) return;
    state.playMode.sceneWidth = Math.max(160, Math.min(Number(playSceneWidthInput?.value) || Number(state.playMode.sceneWidth) || 640, 4096));
    state.playMode.sceneHeight = Math.max(120, Math.min(Number(playSceneHeightInput?.value) || Number(state.playMode.sceneHeight) || 360, 2160));
    state.playMode.worldWidth = Math.max(state.playMode.sceneWidth, Math.min(Number(playWorldWidthInput?.value) || Number(state.playMode.worldWidth) || Math.max(1600, state.playMode.sceneWidth), 20000));
    state.playMode.groundY = Math.max(32, Math.min(Number(playGroundYInput?.value) || Number(state.playMode.groundY) || Math.round(state.playMode.sceneHeight * 0.84), state.playMode.sceneHeight - 8));
    state.playMode.actorScale = Math.max(0.5, Math.min(Number(playActorScaleInput?.value) || Number(state.playMode.actorScale) || 3, 32));
    if (playBackgroundFrameSelect) state.playMode.backgroundFrame = Number(playBackgroundFrameSelect.value);
    if (playBackgroundScaleSelect) state.playMode.backgroundScale = playBackgroundScaleSelect.value || state.playMode.backgroundScale || "cover";
    if (playGridOverBgInput) state.playMode.showGridOverlay = playGridOverBgInput.checked;
    if (playCameraFollowInput) state.playMode.cameraFollow = playCameraFollowInput.checked;
    if (playAutoScrollInput) state.playMode.autoScroll = playAutoScrollInput.checked;
    if (playScrollSpeedInput) state.playMode.scrollSpeed = Math.max(0, Math.min(Number(playScrollSpeedInput.value) || 0, 20));
    if (playMoveSpeedInput) state.playMode.moveSpeed = Math.max(0.25, Math.min(Number(playMoveSpeedInput.value) || 3, 20));
    if (playAccelerationInput) state.playMode.acceleration = Math.max(0, Math.min(Number(playAccelerationInput.value) || 0, 120));
    if (playFrictionInput) state.playMode.friction = Math.max(0, Math.min(Number(playFrictionInput.value) || 0, 120));
    if (playVariableJumpInput) state.playMode.variableJump = playVariableJumpInput.checked;
    for (const [element, key] of [[playRunFrameSelect, "runFrame"], [playRiseFrameSelect, "riseFrame"], [playFallFrameSelect, "fallFrame"]]) {
      if (element) state.playMode[key] = element.value === "" ? null : Number(element.value);
    }
    if (playJumpStrengthInput) state.playMode.jumpStrength = Math.max(0.5, Math.min(Number(playJumpStrengthInput.value) || 8, 30));
    if (playGravityInput) state.playMode.gravity = Math.max(0.05, Math.min(Number(playGravityInput.value) || 0.45, 4));
    if (playObjectSnapSelect) state.playMode.objectSnap = [1, 4, 8, 16, 32].includes(Number(playObjectSnapSelect.value)) ? Number(playObjectSnapSelect.value) : 1;
    const prop = state.playMode.props?.[selectedPlayProp];
    if (prop) {
      prop.x = Number(playPropXInput?.value) || 0;
      prop.y = Number(playPropYInput?.value) || 0;
      prop.scale = Math.max(1, Math.min(Number(playPropScaleInput?.value) || state.playMode.actorScale || 3, 16));
      if (playPropSolidInput) prop.solid = playPropSolidInput.checked;
      if (playPropDepthSelect) prop.voxelInFront = playPropDepthSelect.value === "front";
      if (playPropDialogueSelect) prop.dialogueCharacterId = playPropDialogueSelect.value || "";
      if (playPropTargetSceneSelect) prop.targetSceneId = playPropTargetSceneSelect.value || "";
      if (playPropTargetXInput) prop.targetX = playPropTargetXInput.value.trim() ? Math.max(0, Math.min(Number(playPropTargetXInput.value) || 0, 20000)) : null;
      if (playPropTargetYInput) prop.targetY = playPropTargetYInput.value.trim() ? Math.max(0, Math.min(Number(playPropTargetYInput.value) || 0, 2160)) : null;
      if (playPropPrefabSelect) prop.prefabId = playPropPrefabSelect.value || "";
    }
    const layer = state.playMode.visualLayers?.[selectedPlayLayer];
    if (layer) {
      const frameValue = Number(playLayerFrameSelect?.value);
      layer.frame = Number.isFinite(frameValue) ? Math.max(-1, Math.min(frameValue, state.frames.length - 1)) : -1;
      layer.scale = clampFiniteNumber(playLayerScaleInput?.value, layer.scale ?? 3, 0.5, 32);
      layer.parallax = clampFiniteNumber(playLayerParallaxInput?.value, layer.parallax ?? 0, -4, 4);
      layer.y = clampFiniteNumber(playLayerYInput?.value, layer.y ?? 0, -1024, 2160);
      layer.opacity = Math.max(0, Math.min(Number(playLayerOpacityInput?.value ?? layer.opacity ?? 1), 1));
      layer.repeatX = playLayerRepeatInput ? playLayerRepeatInput.checked : layer.repeatX !== false;
      layer.visible = playLayerVisibleInput ? playLayerVisibleInput.checked : layer.visible !== false;
    }
    saveDialogueEdits({ render: false });
    normalizeProject();
  }
  // Game payload
  function buildTinyGamePayload() {
    syncPlayModeControlsForExport();
    captureActivePlayScene();
    const usedFrames = new Set();
    const actorFrames = new Set();
    const objectFrames = new Set();
    const collect = scene => {
      for (const key of ["idleClip", "runClip", "leftClip", "rightClip", "upClip", "downClip", ...playExtraClipKeys]) window.PixelBugPlayRuntimeCore.parseClip(scene[key], state.frames.length).forEach(value => { usedFrames.add(value); actorFrames.add(value); });
      [scene.runFrame, scene.riseFrame, scene.fallFrame].forEach(value => {
        if (value != null) { usedFrames.add(value); actorFrames.add(value); }
      });
      [scene.idleFrame, scene.walkFrame, scene.jumpFrame].forEach(value => { usedFrames.add(value); actorFrames.add(value); });
      [scene.backgroundFrame, scene.sceneryFrame].forEach(value => usedFrames.add(value));
      (scene.visualLayers || []).forEach(item => usedFrames.add(item.frame));
      (scene.props || []).forEach(prop => { usedFrames.add(prop.frame); objectFrames.add(prop.frame); if (prop.componentAltFrame != null) { usedFrames.add(prop.componentAltFrame); objectFrames.add(prop.componentAltFrame); } });
      (scene.dialogue?.characters || []).forEach(character => { usedFrames.add(character.frame); objectFrames.add(character.frame); });
      (scene.dialogue?.lines || []).forEach(line => { usedFrames.add(line.frame); objectFrames.add(line.frame); });
    };
    (state.playMode.scenes || []).forEach(collect);
    collect(state.playMode);
    const frameImages = {};
    const spriteFrames = { actor: {}, object: {} };
    Array.from(usedFrames).forEach(index => {
      const safeIndex = Number(index);
      if (safeIndex >= 0 && safeIndex < state.frames.length) frameImages[safeIndex] = playFrameDataUrl(safeIndex);
    });
    Array.from(actorFrames).forEach(index => {
      const safeIndex = Number(index);
      if (safeIndex >= 0 && safeIndex < state.frames.length) spriteFrames.actor[safeIndex] = playSpriteDataRecord(safeIndex, true);
    });
    Array.from(objectFrames).forEach(index => {
      const safeIndex = Number(index);
      if (safeIndex >= 0 && safeIndex < state.frames.length) spriteFrames.object[safeIndex] = playSpriteDataRecord(safeIndex, false);
    });
    const playMode = clone(state.playMode);
    if (playMode.nodeEditor?.runtime) {
      playMode.nodeEditor.runtime.variables = {};
      playMode.nodeEditor.runtime.checkpoint = null;
    }
    return {
      projectId: ensureProjectId(state),
      title: String(state.name || "Pixel Bug Tiny Game").slice(0, 64),
      exportWidth: Math.max(160, Math.min(Number(state.playMode.sceneWidth) || 640, 4096)),
      exportHeight: Math.max(120, Math.min(Number(state.playMode.sceneHeight) || 360, 2160)),
      artWidth: projectWidth(),
      artHeight: projectHeight(),
      sceneBackground: canvasBackgroundColor(),
      playMode,
      playUi: playUiMod(),
      frames: frameImages,
      spriteFrames
    };
  }
  // Html escape
  function buildTinyGameHtml(payload) {
    const builder = window.PixelBugTinyGameExport?.buildTinyGameHtml;
    if (typeof builder !== "function") throw new Error("Tiny game export module is unavailable.");
    return builder(payload);
  }
  // Export game
  function validatePlayGame(announce = true) {
    captureActivePlayScene();
    const result = window.PixelBugPlayWorkspace?.validate?.(state.playMode) || { errors: [], warnings: [] };
    if (announce) setStatus(result.errors.length ? `Game check failed: ${result.errors[0]}` : result.warnings.length ? `Game check passed with ${result.warnings.length} warning${result.warnings.length === 1 ? "" : "s"}: ${result.warnings[0]}` : "Game check passed. Scene links and scoped rules are valid.");
    window.PixelBugPlayGuide?.render?.();
    return result;
  }
  async function exportTinyPlayGame() {
    if (!playCanvas) return;
    const wasRunning = playRunning;
    if (wasRunning) setPlayRunning(false);
    try {
      const validation = validatePlayGame(false);
      if (validation.errors.length) { setStatus(`Tiny game export stopped: ${validation.errors[0]}`); return; }
      const payload = buildTinyGamePayload();
      const html = buildTinyGameHtml(payload);
      const res = await window.pixelBug.saveFile({
        title: "Export Tiny Game",
        defaultPath: "pixel-bug-tiny-game.html",
        filters: [{ name: "HTML Game", extensions: ["html"] }],
        data: html
      });
      setStatus(res?.ok ? (new Set((payload.playMode.scenes || []).map(scene => scene.worldType === "voxel3d" ? "voxel" : "2d")).size > 1 ? "Hybrid 2D/voxel game exported with cross-mode scenes and shared rule state." : payload.playMode.worldType === "voxel3d" ? "Voxel game exported with scenes, rule events, dialogue, audio and turntable controls." : "Tiny game exported as a standalone HTML file.") : "Save cancelled.");
    } catch (err) {
      setStatus(`Tiny game export failed: ${err.message}`);
    } finally {
      if (wasRunning) setPlayRunning(true);
    }
  }

  return {
    buildTinyGamePayload, buildTinyGameHtml, validatePlayGame, exportTinyPlayGame
  };
})();
