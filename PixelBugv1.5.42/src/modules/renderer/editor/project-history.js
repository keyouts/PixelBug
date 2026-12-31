const {
  historyLimit, clearVoxelModeHistory, finalizePendingHistory, cancelPendingHistory, rollbackPendingHistory,
  resetBaseHistory, pushHistory, applyBaseHistory, cloneVoxelModeModel, voxelModeModelsMatch,
  pushVoxelModeHistoryEntry, pushVoxelModeSnapshotHistory, pushVoxelModePoseHistory,
  restoreVoxelModePoseHistory, restoreVoxelModeModelSnapshot
} = (() => {
  // Module state
  let historyPendingBefore = null;
  let historyPendingRedo = null;

  function historyLimit() { const maxDim = Math.max(projectWidth(), projectHeight()); return maxDim >= 256 ? 16 : maxDim >= 128 ? 32 : 60; }
  function voxelHistoryLimit() { const model = voxelModel(); const maxDim = Math.max(model.width, model.height, model.depth); return voxelModeMap().size > VOXEL_MODE_HEAVY_CUBE_LIMIT || maxDim >= 40 ? 36 : 60; }
  function cloneBaseHistoryState() { const keptVoxel = state.voxelModel; const keptAudio = state.playMode?.audioLibrary; try { state.voxelModel = null; if (state.playMode) state.playMode.audioLibrary = []; return clone(state); } finally { state.voxelModel = keptVoxel; if (state.playMode) state.playMode.audioLibrary = keptAudio; } }
  function clearVoxelModeHistory() { voxelModeUndoStack = []; voxelModeRedoStack = []; voxelModeStrokeBefore = null; voxelModeSnapshotBefore = null; }
  function finalizePendingHistory() {
    if (!historyPendingBefore) return false;
    const before = historyPendingBefore, pendingRedo = historyPendingRedo;
    historyPendingBefore = null; historyPendingRedo = null;
    const keptVoxel = state.voxelModel;
    const keptAudio = state.playMode?.audioLibrary;
    let patch;
    state.voxelModel = null;
    if (state.playMode) state.playMode.audioLibrary = [];
    try { patch = HistoryPatches.create(before, state); } finally { state.voxelModel = keptVoxel; if (state.playMode) state.playMode.audioLibrary = keptAudio; }
    if (!patch.changes.length) { if (pendingRedo) redoStack = pendingRedo; return false; }
    undoStack.push(patch);
    while (undoStack.length > historyLimit()) undoStack.shift();
    return true;
  }
  function cancelPendingHistory() { historyPendingBefore = null; if (historyPendingRedo) redoStack = historyPendingRedo; historyPendingRedo = null; }
  function rollbackPendingHistory() {
    if (!historyPendingBefore) return false;
    const before = historyPendingBefore, pendingRedo = historyPendingRedo, keptVoxel = state.voxelModel, keptAudio = state.playMode?.audioLibrary || [];
    historyPendingBefore = null; historyPendingRedo = null; state.voxelModel = null; if (state.playMode) state.playMode.audioLibrary = [];
    try { const patch = HistoryPatches.create(before, state); if (!patch.changes.length) { if (pendingRedo) redoStack = pendingRedo; return false; } state = HistoryPatches.apply(state, patch, "undo"); }
    finally { state.voxelModel = keptVoxel; if (!state.playMode) state.playMode = {}; state.playMode.audioLibrary = keptAudio; }
    if (pendingRedo) redoStack = pendingRedo; clampActive(); syncControls(); invalidateArtworkCaches(); renderAll({ persist: false }); return true;
  }
  function resetBaseHistory() { undoStack = []; redoStack = []; historyPendingBefore = null; historyPendingRedo = null; layerOpacityHistoryActive = false; }
  function pushHistory() { finalizePendingHistory(); historyPendingBefore = cloneBaseHistoryState(); historyPendingRedo = redoStack; redoStack = []; window.PixelBugSnapshots?.markDirty?.(); window.PixelBugDocuments?.markDirty?.(); }
  function applyBaseHistory(entry, direction) {
    const keptVoxel = state.voxelModel;
    const keptAudio = state.playMode?.audioLibrary || [];
    state.voxelModel = null;
    if (state.playMode) state.playMode.audioLibrary = [];
    try { state = HistoryPatches.apply(state, entry, direction); } finally { state.voxelModel = keptVoxel; if (!state.playMode) state.playMode = {}; state.playMode.audioLibrary = keptAudio; }
    voxelModeCubeMap = null;
    invalidateVoxelModePreviewBlocks();
    clampActive();
    syncControls();
    renderAll();
    if (playModeScreen) window.PixelBugNodeEditor?.render?.();
  }
  function cloneVoxelModeModel() { syncVoxelModelFromMap(); return clone(voxelModel()); }
  function voxelModeModelsMatch(a, b) {
    if (!a || !b) return false;
    try { return JSON.stringify(normalizeVoxelModel(a)) === JSON.stringify(normalizeVoxelModel(b)); } catch (_err) { return false; }
  }
  function pushVoxelModeHistoryEntry(entry) {
    if (!entry) return false;
    voxelModeUndoStack.push(entry);
    while (voxelModeUndoStack.length > voxelHistoryLimit()) voxelModeUndoStack.shift();
    voxelModeRedoStack = [];
    return true;
  }
  function makeVoxelModeSnapshotEntry(before, after = null) {
    const beforeModel = before ? normalizeVoxelModel(before) : null;
    const afterModel = after ? normalizeVoxelModel(after) : cloneVoxelModeModel();
    if (!beforeModel || voxelModeModelsMatch(beforeModel, afterModel)) return null;
    return { __pixelBugVoxelSnapshot: true, before: beforeModel, after: afterModel };
  }
  function pushVoxelModeSnapshotHistory(before, after = null) { return pushVoxelModeHistoryEntry(makeVoxelModeSnapshotEntry(before, after)); }
  function pushVoxelModePoseHistory(before) {
    const after = PixelBugVoxelPoseHistory.capture(voxelModel());
    return PixelBugVoxelPoseHistory.changed(before, after) && pushVoxelModeHistoryEntry({ __pixelBugVoxelPose: true, before, after });
  }
  function restoreVoxelModePoseHistory(snapshot) {
    if (!PixelBugVoxelPoseHistory.restore(voxelModel(), snapshot)) return;
    invalidateVoxelModePosePreview(); if (voxelModeScreen) { for (const chain of voxelModel().armature?.ikChains || []) voxelModeSyncIkTarget(chain.endBoneId); renderVoxelMode(); } else renderAll({ persist: false }); saveLocal();
  }
  function restoreVoxelModeModelSnapshot(model) {
    if (!model) return;
    state.voxelModel = normalizeVoxelModel(model);
    voxelModeAnimationEditingFrame = state.voxelModel.animationActiveFrame;
    voxelModeAnimationFrame = Math.max(0,voxelModeAnimationEditingFrame);
    const wasPlaying=voxelModeAnimationPlaying;
    voxelModeAnimationPlaying=false;
    voxelModeCubeMap = null;
    voxelModeSelectionBox = null;
    voxelModeSelectionKeys = null;
    voxelModeSelectionDrag = null;
    invalidateVoxelModePreviewBlocks();
    syncVoxelModelFromMap();
    if(wasPlaying) updateVoxelModeAnimationLoop();
    if (voxelModeScreen) renderVoxelMode();
    else renderAll({ persist: false });
    saveLocal();
  }

  return {
    historyLimit, clearVoxelModeHistory, finalizePendingHistory, cancelPendingHistory, rollbackPendingHistory,
    resetBaseHistory, pushHistory, applyBaseHistory, cloneVoxelModeModel, voxelModeModelsMatch,
    pushVoxelModeHistoryEntry, pushVoxelModeSnapshotHistory, pushVoxelModePoseHistory,
    restoreVoxelModePoseHistory, restoreVoxelModeModelSnapshot
  };
})();
