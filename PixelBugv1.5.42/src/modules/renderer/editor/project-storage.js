const {
  freshProject, newLayer, blankPixels, clone, prepareProject, parseProjectAsync, takeProjectParseInfo,
  authoringState, projectSerializationState, serializeProjectAsync, serializeSessionAsync, serializeProject,
  setLayerSource, clearLayerSource, frame, activeLayerRecord, resolveLinkedLayer, layer, setStatus,
  isHexColor, syncColorInputs, saveLocalNow, saveLocal, handleWindowCloseRequest, renderRecoverySnapshots,
  createRecoverySnapshot, renderProjectHealth, runWhenIdle, runStartupTasks, invalidateArtworkCaches,
  activeFrameSignature, schedulePlayDraw, applyRecoveredProject, loadLocal, loadRecoveryFile
} = (() => {
  // Module state
  const STARTUP_DEFER_MS = 16;
  let lastProjectParseInfo = { readOnly: false, warnings: [] };
  let playDrawFrame = null;
  const playFrameSignatureCache = new Map();

  function freshProject(width, height = width) {
    width = Math.max(1, Number(width) || 32);
    height = Math.max(1, Number(height) || width);
    const project = {
      name: "Pixel Bug Project", size: Math.max(width, height), width, height, palette: [...DEFAULT_PALETTE], activePalettePreset: 0, palettePresets: [{ name: "Base", colors: [...DEFAULT_PALETTE] }], activeFrame: 0, activeLayer: 0, layerGroups: [],
      frames: [{ duration: 120, tag: "", layers: [newLayer(width, "Layer 1", height)] }],
      animation: { activeClipId: "clip-main", clips: [{ id: "clip-main", name: "Main", start: 0, end: 0, loop: "loop" }] },
      tilemap: { activeTileId: "", tiles: [], map: WorkflowFeatures.normalizeTileMap({}) },
      voxelModel: defaultVoxelModel(32),
      playMode: { idleFrame: 0, walkFrame: 0, jumpFrame: 0, sceneWidth: 640, sceneHeight: 360, worldWidth: 1600, groundY: 300, actorScale: 3, moveSpeed: 3, jumpStrength: 8, gravity: 0.45, objectSnap: 1, backgroundFrame: -1, backgroundScale: "cover", voxelBackgroundAssetId: "", voxelBackgroundYaw: 0, showGridOverlay: true, cameraFollow: true, autoScroll: false, scrollSpeed: 1.25, sceneryFrame: -1, sceneryScale: 3, scenerySpeed: 0.45, sceneryY: 248, visualLayers: defaultPlayVisualLayers(), props: [], voxelAssets: [], spriteAssets: [], voxelActorAssetId: "", voxelIdlePoseId: "", voxelWalkPoseId: "", voxelJumpPoseId: "", voxelIdlePoseClip: "", voxelWalkPoseClip: "", voxelPoseClipTicks: 8, dialogue: defaultDialogueState(), ui: defaultPlayUiMod(), activeSceneId: "scene-main", scenes: [], variables: {}, inventory: [], prefabs: [], checkpoint: null, audioLibrary: [], audioMixer: { master: 1, music: 0.85, sfx: 1, muteMusic: false, muteSfx: false }, audio: { assetId: "", name: "", dataUrl: "", volume: 0.7, loop: true } }
    };
    ensureProjectId(project);
    return window.PixelBugProjectGuard.stamp(project);
  }
  function newLayer(width, name = "Layer", height = width) { return { name, visible: true, opacity: 1, blendMode: "source-over", groupId: null, alphaLock: false, clipping: false, linkedFrame: -1, linkedLayer: -1, pixels: blankPixels(width, height), sourceWidth: width, sourceHeight: height, sourcePixels: blankPixels(width, height) }; }
  function blankPixels(width, height = width) { return Array.from({ length: height }, () => Array.from({ length: width }, () => null)); }
  function clone(obj) { return typeof structuredClone === "function" ? structuredClone(obj) : JSON.parse(JSON.stringify(obj)); }
  function prepareProject(project) { return window.PixelBugProjectGuard.prepare(project); }
  function parseProjectAsync(text) {
    lastProjectParseInfo = { readOnly: false, warnings: [] };
    return new Promise((resolve, reject) => {
      const worker = new Worker("./workers/project-parser-worker.js");
      const timer = setTimeout(() => { worker.terminate(); reject(new Error("Project validation timed out.")); }, 30000);
      worker.onmessage = event => {
        clearTimeout(timer);
        worker.terminate();
        if (event.data?.ok) {
          lastProjectParseInfo = {
            readOnly: event.data.info?.readOnly === true,
            warnings: Array.isArray(event.data.info?.warnings) ? event.data.info.warnings.map(item => String(item || "").slice(0, 300)).slice(0, 12) : []
          };
          resolve(event.data.project);
        } else reject(new Error(event.data?.error || "Project validation failed."));
      };
      worker.onerror = () => { clearTimeout(timer); worker.terminate(); reject(new Error("Project validation failed.")); };
      worker.postMessage({ text: String(text || "") });
    });
  }
  function takeProjectParseInfo() {
    const info = lastProjectParseInfo;
    lastProjectParseInfo = { readOnly: false, warnings: [] };
    return info;
  }
  function authoringState() {
    return playAuthoringBoundary.original ? { ...state, playMode: playAuthoringBoundary.original } : state;
  }
  function projectSerializationState(project = null) {
    if (project) {
      const snapshot = clone(project);
      ensureProjectId(snapshot);
      window.PixelBugProjectGuard.stamp(snapshot);
      return snapshot;
    }
    captureActivePlayScene();
    ensureProjectId(state);
    window.PixelBugProjectGuard.stamp(state);
    return clone(authoringState());
  }
  function serializeProjectAsync(space = 0, project = null) {
    const snapshot = projectSerializationState(project);
    return projectSerializationController.serializeProject(snapshot, space).catch(() => ProjectPackage.stringify(snapshot, space));
  }
  function serializeSessionAsync(documents, activeDocumentId, space = 0) {
    return projectSerializationController.serializeSession(documents, activeDocumentId, space).catch(() => SessionRecovery.serialize(documents, activeDocumentId, ProjectPackage, space));
  }
  function serializeProject(space = 0) {
    if (!playAuthoringBoundary.original) {
      captureActivePlayScene();
      ensureProjectId(state);
      window.PixelBugProjectGuard.stamp(state);
      return ProjectPackage.stringify(state, space);
    }
    const runtimeMode = state.playMode;
    state.playMode = playAuthoringBoundary.original;
    try {
      ensureProjectId(state);
      window.PixelBugProjectGuard.stamp(state);
      return ProjectPackage.stringify(state, space);
    } finally {
      state.playMode = runtimeMode;
    }
  }
  function setLayerSource(projectLayer, width = projectWidth(), height = projectHeight()) { projectLayer.sourceWidth = width; projectLayer.sourceHeight = height; projectLayer.sourceSize = Math.max(width, height); projectLayer.sourcePixels = clone(projectLayer.pixels); }
  function clearLayerSource(projectLayer = layer()) { delete projectLayer.sourceSize; delete projectLayer.sourcePixels; }
  function frame() { return state.frames[state.activeFrame]; }
  function activeLayerRecord() { return frame().layers[state.activeLayer]; }
  function resolveLinkedLayer(projectLayer, frameIndex = state.activeFrame, layerIndex = state.activeLayer) {
    let current = projectLayer;
    let currentFrame = frameIndex;
    let currentLayer = layerIndex;
    const seen = new Set();
    for (let depth = 0; depth < 16; depth++) {
      if (!current || Number(current.linkedFrame) < 0 || Number(current.linkedLayer) < 0) return current;
      const key = `${currentFrame}:${currentLayer}`;
      if (seen.has(key)) return current;
      seen.add(key);
      const nextFrame = Math.max(0, Math.min(Number(current.linkedFrame), state.frames.length - 1));
      const nextLayer = Math.max(0, Math.min(Number(current.linkedLayer), (state.frames[nextFrame]?.layers?.length || 1) - 1));
      if (nextFrame === currentFrame && nextLayer === currentLayer) return current;
      current = state.frames[nextFrame]?.layers?.[nextLayer] || current;
      currentFrame = nextFrame;
      currentLayer = nextLayer;
    }
    return current;
  }
  function layer() { return resolveLinkedLayer(activeLayerRecord(), state.activeFrame, state.activeLayer); }
  function setStatus(msg) {
    const message = String(msg || "");
    statusBox.textContent = message;
    if (voxelModeStatusBox) voxelModeStatusBox.textContent = message;
    exportPreflightController?.notify?.(message);
  }
  function isHexColor(value) { return /^#[0-9a-f]{6}$/i.test(value); }
  function syncColorInputs(nextColor = color) { colorPicker.value = nextColor; if (paletteColorWheel) paletteColorWheel.value = nextColor; if (paletteHexInput) paletteHexInput.value = nextColor; if (voxelModeColorInput) voxelModeColorInput.value = nextColor; }
  function saveLocalNow(revision) { return recoveryWorkflowController.saveNow(revision); }
  function flushRecoveryNow() { return recoveryWorkflowController.flush(); }
  function discardRecovery() { return recoveryWorkflowController.discard(); }
  function saveLocal() { return recoveryWorkflowController.schedule(); }
  function handleWindowCloseRequest() { return recoveryWorkflowController.handleCloseRequest(); }
  function renderRecoverySnapshots() { return recoveryPanelController.render(); }
  function createRecoverySnapshot() { return recoveryPanelController.createSnapshot(); }
  function renderProjectHealth() {
    if (!projectHealthGrid || !projectHealthWarnings) return;
    const health = ProjectHealth.inspect(state, { undoStack, redoStack, stringify: project => ProjectPackage.stringify(project) });
    const records = [
      ["Canvas", `${health.width} × ${health.height}`],
      ["Frames", String(health.frames)],
      ["Layers", `${health.layers} total · ${health.visibleLayers} visible`],
      ["Pixel cells", health.pixelCells.toLocaleString()],
      ["Embedded audio", `${health.audioAssets} asset${health.audioAssets === 1 ? "" : "s"} · ${ProjectHealth.formatBytes(health.embeddedAudioBytes)}`],
      ["Undo memory", ProjectHealth.formatBytes(health.undoBytes + health.redoBytes)],
      ["Saved project", ProjectHealth.formatBytes(health.projectBytes)]
    ];
    projectHealthGrid.innerHTML = "";
    records.forEach(([label, value]) => {
      const term = document.createElement("dt");
      term.textContent = label;
      const detail = document.createElement("dd");
      detail.textContent = value;
      projectHealthGrid.append(term, detail);
    });
    projectHealthWarnings.innerHTML = "";
    if (!health.warnings.length) {
      const ok = document.createElement("p");
      ok.className = "project-health-ok";
      ok.textContent = "No project limit warnings were detected.";
      projectHealthWarnings.appendChild(ok);
    } else health.warnings.forEach(message => {
      const warning = document.createElement("p");
      warning.className = "project-health-warning";
      warning.textContent = message;
      projectHealthWarnings.appendChild(warning);
    });
    if (projectHealthStatus) projectHealthStatus.textContent = `Project health updated with ${health.warnings.length} warning${health.warnings.length === 1 ? "" : "s"}.`;
  }
  function runWhenIdle(callback, timeout = 1000) {
    if (typeof requestIdleCallback === "function") {
      requestIdleCallback(callback, { timeout });
      return;
    }
    setTimeout(callback, STARTUP_DEFER_MS);
  }
  function runStartupTasks(tasks) {
    const pending = Array.isArray(tasks) ? tasks.slice() : [];
    const next = () => {
      const task = pending.shift();
      if (!task) return;
      try { task(); } catch (error) { console.warn("Startup task skipped", error); }
      if (pending.length) runWhenIdle(next, 1200);
    };
    runWhenIdle(next, 1200);
  }
  function invalidatePlayFrameCache() { artworkCacheStamp++; playFrameCanvasCache.clear(); playSpriteCanvasCache.clear(); playFrameSignatureCache.clear(); }
  function invalidateArtworkCaches() {
    artworkCacheStamp++;
    pixelBufferCache = new WeakMap();
    pixelPaintTracker.reset();
    playFrameCanvasCache.clear();
    compositedFrameCanvasCache.clear();
    playSpriteCanvasCache.clear();
    playFrameSignatureCache.clear();
    printCanvasCache = null;
    largePrintPreviewCache = null;
    largePrintPreviewDocument = null;
  }
  function pixelGridStamp(pixels) {
    if (!Array.isArray(pixels)) return "0:0";
    let count = 0;
    let first = "";
    let last = "";
    for (let y = 0; y < pixels.length; y++) for (let x = 0; x < (pixels[y]?.length || 0); x++) {
      const value = pixels[y][x];
      if (!value) continue;
      count++;
      if (!first) first = `${x},${y},${value}`;
      last = `${x},${y},${value}`;
    }
    return `${count}:${first}:${last}`;
  }
  function activeFrameSignature(index = state.activeFrame) {
    const safeIndex = Math.max(0, Math.min(Number(index) || 0, state.frames.length - 1));
    const f = state.frames[safeIndex];
    if (!f) return "missing";
    const cached = playFrameSignatureCache.get(safeIndex);
    if (cached && cached.frameData === f && cached.stamp === artworkCacheStamp) return cached.signature;
    const signature = `${safeIndex}:${projectWidth()}:${projectHeight()}:${f.layers.length}:${f.layers.map(layer => `${layer.visible ? 1 : 0}:${Number(layer.opacity ?? 1).toFixed(3)}:${layer.blendMode || "source-over"}:${layer.name || ""}:${pixelGridStamp(layerPlayablePixels(layer))}`).join("|")}`;
    playFrameSignatureCache.set(safeIndex, { frameData: f, stamp: artworkCacheStamp, signature });
    return signature;
  }
  function schedulePlayDraw() {
    if (!playCtx || playRunning) return;
    cancelAnimationFrame(playDrawFrame);
    playDrawFrame = requestAnimationFrame(drawPlayScene);
  }
  function applyRecoveredProject(next) {
    if (playRunning) setPlayRunning(false);
    else if (playAuthoringBoundary.original) restorePlayAuthoringMode();
    state = prepareProject(next);
    clearVoxelModeHistory();
    voxelModeCubeMap = null;
    invalidateVoxelModePreviewBlocks();
    normalizeProject();
    clampActive();
    return true;
  }
  function loadLocal() {
    if (SAFE_RECOVERY_MODE) return false;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved || saved.length > MAX_LOCAL_AUTOSAVE_CHARS) return false;
      const session = SessionRecovery.parse(saved, ProjectPackage);
      if (session) {
        session.documents = session.documents.map(documentRecord => ({ ...documentRecord, project: window.PixelBugProjectGuard.prepare(documentRecord.project) }));
        startupRecoverySession = session;
        const active = session.documents.find(documentRecord => documentRecord.id === session.activeDocumentId) || session.documents[0];
        return applyRecoveredProject(clone(active.project));
      }
      return applyRecoveredProject(window.PixelBugProjectGuard.parse(saved));
    } catch (_error) {
      return false;
    }
  }
  async function loadRecoveryFile() {
    if (SAFE_RECOVERY_MODE || recoveryWorkflowController.revision() !== 0) return false;
    try {
      const saved = await window.pixelBug.loadRecovery();
      if (!saved || recoveryWorkflowController.revision() !== 0) return false;
      return Boolean(await documentWorkflowController?.restoreRecoveryText?.(saved));
    } catch (_error) {
      return false;
    }
  }

  return {
    freshProject, newLayer, blankPixels, clone, prepareProject, parseProjectAsync, takeProjectParseInfo,
    authoringState, projectSerializationState, serializeProjectAsync, serializeSessionAsync, serializeProject,
    setLayerSource, clearLayerSource, frame, activeLayerRecord, resolveLinkedLayer, layer, setStatus,
    isHexColor, syncColorInputs, saveLocalNow, saveLocal, handleWindowCloseRequest, renderRecoverySnapshots,
    createRecoverySnapshot, renderProjectHealth, runWhenIdle, runStartupTasks, invalidateArtworkCaches,
    activeFrameSignature, schedulePlayDraw, applyRecoveredProject, loadLocal, loadRecoveryFile
  };
})();
