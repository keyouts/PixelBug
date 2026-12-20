const {
  setFileActionsOpen, closeFileActionsMenu, scheduleVoxelPreview, applyVoxelModeLightingPreset,
  invalidateVoxelGeometry, updateStampPerforationLabels
} = (() => {
  // Module state
  let voxelFrame = null;

  function setFileActionsOpen(open) {
    if (!fileActionsBtn || !fileActionsMenu) return;
    fileActionsMenu.hidden = !open;
    fileActionsBtn.setAttribute("aria-expanded", open ? "true" : "false");
  }
  function closeFileActionsMenu() { setFileActionsOpen(false); }
  function scheduleVoxelPreview() {
    cancelAnimationFrame(voxelFrame);
    voxelFrame = requestAnimationFrame(drawVoxelPreview);
  }
  function applyVoxelModeLightingPreset(name) {
    const presets = { studio: { yaw: 35, pitch: -45, ambient: 42 }, sunset: { yaw: -38, pitch: -24, ambient: 34 }, game: { yaw: 48, pitch: -62, ambient: 54 }, unlit: { yaw: 0, pitch: -45, ambient: 100 } };
    const model = voxelModel();
    const preset = presets[name] || presets.studio;
    model.lightingPreset = presets[name] ? name : "studio";
    model.lightYaw = preset.yaw;
    model.lightPitch = preset.pitch;
    model.ambient = preset.ambient;
    syncVoxelModeControls();
    renderVoxelMode();
    saveLocal();
  }
  function invalidateVoxelGeometry() {
    voxelPixelCache = null;
    voxelNeighborCache = null;
    voxelSimplifiedStatusShown = false;
  }
  function updateStampPerforationLabels() {
    if (printStampTeethValue && printStampTeethInput) printStampTeethValue.value = String(Math.round(Number(printStampTeethInput.value) || 10));
    if (printStampRoundnessValue && printStampRoundnessInput) printStampRoundnessValue.value = String(Number(printStampRoundnessInput.value || 0.85).toFixed(2));
  }

  return {
    setFileActionsOpen, closeFileActionsMenu, scheduleVoxelPreview, applyVoxelModeLightingPreset,
    invalidateVoxelGeometry, updateStampPerforationLabels
  };
})();
