const {
  addFrame, deleteFrame, addLayer, deleteLayer, moveLayer, resamplePixels, resizeProject,
  openNewProjectConfirm, closeNewProjectConfirm, confirmNewProject
} = (() => {
  // Frame layer
  function addFrame(copy=false) {
    pushHistory();
    const f = copy ? clone(frame()) : { duration: Number(frameDurationInput.value) || 120, tag: "", layers: [newLayer(projectWidth(), "Layer 1", projectHeight())] };
    const insertAt = state.activeFrame + 1;
    state.frames.splice(insertAt, 0, f);
    window.PixelBugPlayCustomAssetImport.remapSpriteAssets(state.playMode,index=>index>=insertAt?index+1:index);
    state.frames.forEach((projectFrame, frameIndex) => projectFrame.layers.forEach(projectLayer => {
      if (frameIndex !== insertAt && Number(projectLayer.linkedFrame) >= insertAt) projectLayer.linkedFrame++;
    }));
    (state.animation?.clips || []).forEach(clip => { if (clip.start >= insertAt) clip.start++; if (clip.end >= insertAt) clip.end++; });
    state.activeFrame = insertAt;
    state.activeLayer = 0;
    selectedAnimationFrames = new Set([insertAt]);
    frameSelectionAnchor = insertAt;
    renderAll();
  }
  function deleteFrame() {
    if (state.frames.length === 1) return setStatus("At least one frame is required.");
    pushHistory();
    const removed = state.activeFrame;
    state.frames.splice(removed, 1);
    window.PixelBugPlayCustomAssetImport.remapSpriteAssets(state.playMode,index=>index===removed?null:index>removed?index-1:index);
    state.frames.forEach(projectFrame => projectFrame.layers.forEach(projectLayer => {
      if (Number(projectLayer.linkedFrame) === removed) { projectLayer.linkedFrame = -1; projectLayer.linkedLayer = -1; }
      else if (Number(projectLayer.linkedFrame) > removed) projectLayer.linkedFrame--;
    }));
    (state.animation?.clips || []).forEach(clip => {
      clip.start = Math.max(0, Math.min(clip.start > removed ? clip.start - 1 : clip.start, state.frames.length - 1));
      clip.end = Math.max(clip.start, Math.min(clip.end >= removed ? clip.end - 1 : clip.end, state.frames.length - 1));
    });
    clampActive();
    selectedAnimationFrames = new Set([state.activeFrame]);
    frameSelectionAnchor = state.activeFrame;
    renderAll();
  }
  function addLayer(copy=false) { pushHistory(); const l = copy ? clone(layer()) : newLayer(projectWidth(), `Layer ${frame().layers.length + 1}`, projectHeight()); frame().layers.splice(state.activeLayer + 1, 0, l); state.activeLayer++; renderAll(); }
  function deleteLayer() { if (frame().layers.length === 1) return setStatus("At least one layer is required."); pushHistory(); frame().layers.splice(state.activeLayer, 1); clampActive(); renderAll(); }
  function moveLayer(dir) { const layers = frame().layers, i = state.activeLayer, j = i + dir; if (j < 0 || j >= layers.length) return; pushHistory(); [layers[i], layers[j]] = [layers[j], layers[i]]; state.activeLayer = j; renderAll(); }
  function dominantPixel(pixels, x0, y0, x1, y1) {
    const counts = new Map();
    let best = null;
    let bestCount = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const px = pixels[y]?.[x] || null;
        if (!px) continue;
        const nextCount = (counts.get(px) || 0) + 1;
        counts.set(px, nextCount);
        if (nextCount > bestCount) {
          best = px;
          bestCount = nextCount;
        }
      }
    }
    return best;
  }
  function resamplePixels(pixels, nextWidth, nextHeight = nextWidth) {
    const oldHeight = pixels?.length || 0;
    const oldWidth = pixels?.[0]?.length || oldHeight;
    const next = blankPixels(nextWidth, nextHeight);
    if (!oldWidth || !oldHeight) return next;
    const scaleX = oldWidth / nextWidth;
    const scaleY = oldHeight / nextHeight;
    for (let y = 0; y < nextHeight; y++) {
      for (let x = 0; x < nextWidth; x++) {
        const sx = Math.min(oldWidth - 1, Math.floor((x + 0.5) * scaleX));
        const sy = Math.min(oldHeight - 1, Math.floor((y + 0.5) * scaleY));
        next[y][x] = pixels[sy]?.[sx] || null;
      }
    }
    return next;
  }
  function samePixelGrid(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let y = 0; y < a.length; y++) {
      if (!Array.isArray(a[y]) || !Array.isArray(b[y]) || a[y].length !== b[y].length) return false;
      for (let x = 0; x < a[y].length; x++) if ((a[y][x] || null) !== (b[y][x] || null)) return false;
    }
    return true;
  }
  function layerResizeSource(projectLayer, currentWidth = projectWidth(), currentHeight = projectHeight()) {
    const currentPixels = Array.isArray(projectLayer.pixels) ? projectLayer.pixels : blankPixels(currentWidth, currentHeight);
    const sourcePixels = Array.isArray(projectLayer.sourcePixels) ? projectLayer.sourcePixels : null;
    if (pixelGridHasPaint(currentPixels)) return currentPixels;
    if (pixelGridHasPaint(sourcePixels)) return sourcePixels;
    return currentPixels;
  }
  function resizeProject(width, height = width) {
    width = Math.max(1, Math.min(Number(width) || projectWidth(), 512));
    height = Math.max(1, Math.min(Number(height) || width, 512));
    const currentWidth = projectWidth();
    const currentHeight = projectHeight();
    if (width === currentWidth && height === currentHeight) return;
    pushHistory();
    state.frames.forEach(projectFrame => {
      projectFrame.layers.forEach(projectLayer => {
        const priorSourcePixels = Array.isArray(projectLayer.sourcePixels) && pixelGridHasPaint(projectLayer.sourcePixels) ? clone(projectLayer.sourcePixels) : null;
        const priorSourceHeight = priorSourcePixels?.length || 0;
        const priorSourceWidth = priorSourcePixels?.[0]?.length || priorSourceHeight;
        const sourcePixels = layerResizeSource(projectLayer, currentWidth, currentHeight);
        projectLayer.pixels = resamplePixels(sourcePixels, width, height);
        if (priorSourcePixels && (priorSourceWidth < width || priorSourceHeight < height)) {
          projectLayer.sourcePixels = priorSourcePixels;
          projectLayer.sourceWidth = priorSourceWidth;
          projectLayer.sourceHeight = priorSourceHeight;
          projectLayer.sourceSize = Math.max(priorSourceWidth, priorSourceHeight);
        } else {
          projectLayer.sourcePixels = clone(projectLayer.pixels);
          projectLayer.sourceWidth = width;
          projectLayer.sourceHeight = height;
          projectLayer.sourceSize = Math.max(width, height);
        }
      });
    });
    state.width = width;
    state.height = height;
    state.size = Math.max(width, height);
    gridPathCache = null;
    syncControls();
    syncPixelizerSizeToProject();
    renderAll();
    setStatus(`Resampled artwork to ${projectLabel()}.`);
  }
  function resetProject(width, height = width) {
    pushHistory();
    removeImportedPrintLayers(true);
    state = freshProject(width, height);
    clearVoxelModeHistory();
    voxelModeCubeMap = null;
    invalidateVoxelModePreviewBlocks();
    syncControls();
    renderAll();
    setStatus(`New ${projectLabel()} project.`);
  }
  function openNewProjectConfirm() {
    if (!newProjectOverlay) return resetProject(projectWidth(), projectHeight());
    newProjectOverlay.hidden = false;
    confirmNewProjectBtn?.focus();
  }
  function closeNewProjectConfirm() {
    if (!newProjectOverlay) return;
    newProjectOverlay.hidden = true;
    document.querySelector("#new-project-btn")?.focus();
  }
  function confirmNewProject() {
    closeNewProjectConfirm();
    createProjectDocument(freshProject(projectWidth(), projectHeight()), "Untitled Project");
  }

  return {
    addFrame, deleteFrame, addLayer, deleteLayer, moveLayer, resamplePixels, resizeProject,
    openNewProjectConfirm, closeNewProjectConfirm, confirmNewProject
  };
})();
