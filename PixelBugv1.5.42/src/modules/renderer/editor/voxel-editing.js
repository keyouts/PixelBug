const {
  voxelModel, voxelModeKey, rebuildVoxelModeChunkIndex, voxelModeMap, markVoxelModeChunkDirty,
  voxelModeSortedCubes, voxelModeCounts, syncVoxelModelFromMap, invalidateVoxelModePreviewBlocks,
  clearVoxelModePreviewSchedule, voxelModeIsHeavy, voxelModeRememberBefore, beginVoxelModeEditHistory,
  pushVoxelModeDiffHistory, undoVoxelModeEdit, redoVoxelModeEdit, scheduleVoxelModePreviewDraw,
  voxelModeSetCube, voxelModeDeleteCube, voxelModeGetCube, voxelModeSliceMax, voxelModePlaneSize,
  voxelModeCoordFromCell, voxelModeCellFromCoord, voxelModePlaneAxes, voxelModeAxisMax, voxelModeAxisDelta,
  voxelModeBrushDepth, voxelModeCoordsFromCellDepth, voxelModeApplyCoords, voxelModeSliceLabel,
  voxelModeSliceCubeCount, setVoxelModeSlice, moveVoxelModeSlice, moveVoxelModeOccupiedSlice,
  voxelModeOriginCell, voxelModeOriginVisible, alignVoxelModeViewsToOrigin, setVoxelModeOriginFromCell,
  centerVoxelModeOrigin, voxelModeActiveCanvasIndex, voxelModeActiveCanvasName,
  voxelModeSelectionBoundsFromCells, voxelModeSelectionDimensions, voxelModeSelectionKey,
  voxelModeSelectedCubes, setVoxelModeSelectionCubes, voxelModeSelectionCellRect, voxelModeSelectionCount,
  voxelModeSelectionText, updateVoxelModeSelectionControls
} = (() => {
  // Module state
  const VOXEL_MODE_CHUNK_SIZE = 8;
  let voxelModeStaticPreviewFrame = 0;
  let voxelModePreviewTimer = 0;

  // Voxel Mode
  function voxelModel() {
    const model = state.voxelModel;
    if (!model || typeof model !== "object" || !Array.isArray(model.cubes) || !Array.isArray(model.viewCanvases)) {
      state.voxelModel = normalizeVoxelModel(model || {});
    }
    return state.voxelModel;
  }
  function voxelModeKey(x, y, z) { return `${x},${y},${z}`; }
  function voxelModeChunkKey(x, y, z) {
    return `${Math.floor(x / VOXEL_MODE_CHUNK_SIZE)},${Math.floor(y / VOXEL_MODE_CHUNK_SIZE)},${Math.floor(z / VOXEL_MODE_CHUNK_SIZE)}`;
  }
  function rebuildVoxelModeChunkIndex() {
    const map = voxelModeMap();
    voxelModeChunkIndex = new Map();
    map.forEach(cube => {
      const chunkKey = voxelModeChunkKey(cube.x, cube.y, cube.z);
      if (!voxelModeChunkIndex.has(chunkKey)) voxelModeChunkIndex.set(chunkKey, new Set());
      voxelModeChunkIndex.get(chunkKey).add(voxelModeKey(cube.x, cube.y, cube.z));
    });
  }
  function voxelModeMap() {
    if (!voxelModeCubeMap) {
      voxelModeCountCache = null;
      voxelModeCubeMap = new Map();
      const partIds = new Set(voxelModeParts().map(part => part.id));
      const fallbackPartId = voxelModeParts()[0].id;
      const armature = voxelModeArmature();
      const boneIds = new Set(armature.bones.map(bone => bone.id));
      const boneByPart = new Map(armature.bones.map(bone => [bone.partId, bone.id]));
      const fallbackBoneId = armature.bones[0]?.id || "";
      voxelModel().cubes.forEach(cube => {
        const partId = partIds.has(cube.partId) ? cube.partId : fallbackPartId;
        const boneId = boneIds.has(cube.boneId) ? cube.boneId : boneByPart.get(partId) || fallbackBoneId;
        cube.material = VOXEL_MODE_MATERIALS.includes(cube.material) ? cube.material : "matte";
        cube.partId = partId;
        cube.boneId = boneId;
        voxelModeCubeMap.set(voxelModeKey(cube.x, cube.y, cube.z), cube);
      });
      voxelModeChunkIndex = null;
    }
    return voxelModeCubeMap;
  }
  function voxelModeNeighborCoords(x, y, z) {
    return [[x,y,z],[x+1,y,z],[x-1,y,z],[x,y+1,z],[x,y-1,z],[x,y,z+1],[x,y,z-1]];
  }
  function voxelModeChunkKeysNear(x, y, z) {
    return new Set(voxelModeNeighborCoords(x, y, z).map(item => voxelModeChunkKey(item[0], item[1], item[2])));
  }
  function markVoxelModeSliceCellDirty(x, y, z) {
    const model = voxelModel();
    const axes = voxelModePlaneAxes(model.activePlane);
    const distance = Math.abs(({ x, y, z })[axes.slice] - model.activeSlice);
    if (distance > (model.ghostSlices === true ? 1 : 0)) return;
    const cell = voxelModeCellFromCoord(x, y, z);
    voxelModeSliceDirtyCells.add(`${cell.col},${cell.row}`);
  }
  function markVoxelModeChunkDirty(x, y, z) {
    invalidateVoxelModeSharedWeights();
    voxelModeCountCache = null;
    voxelModeChunkKeysNear(x, y, z).forEach(key => voxelModeDirtyChunks.add(key));
    voxelModeNeighborCoords(x, y, z).forEach(item => voxelModeDraftDirtyKeys.add(voxelModeKey(item[0], item[1], item[2])));
    markVoxelModeSliceCellDirty(x, y, z);
    voxelModeSurfaceFacesCache = null;
    voxelModePreviewDirty = true; voxelModeModifierPreviewPlan = null;
  }
  function indexVoxelModeCube(cube, remove = false) {
    if (!voxelModeChunkIndex) rebuildVoxelModeChunkIndex();
    const chunkKey = voxelModeChunkKey(cube.x, cube.y, cube.z);
    if (remove) {
      voxelModeChunkIndex.get(chunkKey)?.delete(voxelModeKey(cube.x, cube.y, cube.z));
      if (!voxelModeChunkIndex.get(chunkKey)?.size) voxelModeChunkIndex.delete(chunkKey);
      return;
    }
    if (!voxelModeChunkIndex.has(chunkKey)) voxelModeChunkIndex.set(chunkKey, new Set());
    voxelModeChunkIndex.get(chunkKey).add(voxelModeKey(cube.x, cube.y, cube.z));
  }
  function voxelModeSortedCubes() {
    return Array.from(voxelModeMap().values()).sort((a, b) => a.z - b.z || a.y - b.y || a.x - b.x);
  }
  function voxelModeCounts() {
    if (voxelModeCountCache) return voxelModeCountCache;
    const fallbackPartId = voxelModeParts()[0]?.id || "part-root";
    const partCounts = new Map();
    const boneCounts = new Map();
    const sliceCounts = { xy: new Map(), xz: new Map(), yz: new Map() };
    voxelModeMap().forEach(cube => {
      const partId = cube.partId || fallbackPartId;
      const boneId = cube.boneId || "";
      partCounts.set(partId, (partCounts.get(partId) || 0) + 1);
      boneCounts.set(boneId, (boneCounts.get(boneId) || 0) + 1);
      sliceCounts.xy.set(cube.z, (sliceCounts.xy.get(cube.z) || 0) + 1);
      sliceCounts.xz.set(cube.y, (sliceCounts.xz.get(cube.y) || 0) + 1);
      sliceCounts.yz.set(cube.x, (sliceCounts.yz.get(cube.x) || 0) + 1);
    });
    voxelModeCountCache = { partCounts, boneCounts, sliceCounts };
    return voxelModeCountCache;
  }
  function syncVoxelModelFromMap() {
    if (!state.voxelModel) state.voxelModel = defaultVoxelModel(32);
    if (voxelModeCubeMap) state.voxelModel.cubes = Array.from(voxelModeCubeMap.values());
    const model = state.voxelModel;
    model.origin = normalizeVoxelOrigin(model.origin, model.width, model.height, model.depth);
    model.activeSlice = Math.max(0, Math.min(Math.round(Number(model.activeSlice) || 0), voxelSliceMaxForDimensions(model.activePlane, model.width, model.height, model.depth)));
    model.armature = normalizeVoxelArmature(model.armature, model.parts, model.width, model.height, model.depth, model.activePartId);
    voxelModePreviewDirty = true;
  }
  function invalidateVoxelModePreviewBlocks() {
    voxelModeCountCache = null;
    invalidateVoxelModeBoneMatrices(true);
    voxelModeSurfaceFacesCache = null;
    voxelModeChunkIndex = null;
    voxelModeChunkFacesCache.clear();
    voxelModeDirtyChunks.clear();
    voxelModeDraftSurfaceCache = null;
    voxelModeDraftSampleCache = null;
    voxelModeDraftDirtyKeys.clear();
    voxelModeSliceDirtyCells.clear();
    voxelModeSliceRenderState = null;
    voxelModePreviewDirty = true; voxelModeModifierPreviewPlan = null;
  }
  function clearVoxelModePreviewSchedule() {
    if (voxelModeStaticPreviewFrame) cancelAnimationFrame(voxelModeStaticPreviewFrame);
    if (voxelModePreviewTimer) clearTimeout(voxelModePreviewTimer);
    voxelModeStaticPreviewFrame = 0;
    voxelModePreviewTimer = 0;
  }
  function voxelModeIsHeavy() {
    return voxelModeMap().size > VOXEL_MODE_HEAVY_CUBE_LIMIT;
  }
  function voxelModeUseDiffHistory() {
    return voxelModeIsHeavy();
  }
  function voxelModeRememberBefore(key) {
    if (!voxelModeStrokeBefore || voxelModeStrokeBefore.has(key)) return;
    const cube = voxelModeMap().get(key);
    voxelModeStrokeBefore.set(key, cube ? { ...cube } : null);
  }
  function beginVoxelModeEditHistory(options = {}) {
    voxelModeSnapshotBefore = null;
    if (options.snapshot === true || !voxelModeUseDiffHistory()) {
      voxelModeStrokeBefore = null;
      voxelModeSnapshotBefore = cloneVoxelModeModel();
      return;
    }
    voxelModeStrokeBefore = new Map();
  }
  function pushVoxelModeDiffHistory() {
    if (voxelModeSnapshotBefore) {
      const before = voxelModeSnapshotBefore;
      voxelModeSnapshotBefore = null;
      return pushVoxelModeSnapshotHistory(before);
    }
    if (!voxelModeStrokeBefore) return false;
    const map = voxelModeMap();
    const before = [];
    const after = [];
    voxelModeStrokeBefore.forEach((previous, key) => {
      const current = map.get(key) || null;
      const previousColor = previous?.color || null;
      const currentColor = current?.color || null;
      const previousMaterial = previous?.material || "matte";
      const currentMaterial = current?.material || "matte";
      const previousPartId = previous?.partId || "part-root";
      const currentPartId = current?.partId || "part-root";
      const previousBoneId = previous?.boneId || "";
      const currentBoneId = current?.boneId || "";
      if (previousColor === currentColor && previousMaterial === currentMaterial && previousPartId === currentPartId && previousBoneId === currentBoneId && (VoxelWeighting?.equal(previous?.weights, current?.weights) ?? true)) return;
      before.push({ key, cube: previous ? { ...previous } : null });
      after.push({ key, cube: current ? { ...current } : null });
    });
    voxelModeStrokeBefore = null;
    if (!before.length) return false;
    return pushVoxelModeHistoryEntry({ __pixelBugVoxelDiff: true, before, after });
  }
  function applyVoxelModeDiff(entry, direction = "undo") {
    const changes = direction === "redo" ? entry.after : entry.before;
    if (!Array.isArray(changes)) return;
    const map = voxelModeMap();
    changes.forEach(change => {
      if (!change || typeof change.key !== "string") return;
      const previous = map.get(change.key);
      if (previous) indexVoxelModeCube(previous, true);
      if (change.cube) {
        const cube = { ...change.cube };
        map.set(change.key, cube);
        indexVoxelModeCube(cube);
        markVoxelModeChunkDirty(cube.x, cube.y, cube.z);
      } else {
        map.delete(change.key);
        const parts = change.key.split(",").map(Number);
        markVoxelModeChunkDirty(parts[0], parts[1], parts[2]);
      }
    });
    voxelModeSurfaceFacesCache = null;
    syncVoxelModelFromMap();
    voxelModeSelectionBox = null;
    voxelModeSelectionKeys = null;
    voxelModeSelectionDrag = null;
    voxelModeShapeDrag = null;
    if (voxelModeScreen) renderVoxelMode();
    else renderAll({ persist: false });
    saveLocal();
    setStatus(direction === "redo" ? "Redid voxel edit." : "Undid voxel edit.");
  }
  function undoVoxelModeEdit() {
    if (!voxelModeUndoStack.length) { setStatus("No Voxel Mode edits to undo."); return false; }
    const entry = voxelModeUndoStack.pop();
    voxelModeRedoStack.push(entry);
    if (entry?.__pixelBugVoxelDiff) applyVoxelModeDiff(entry, "undo");
    else if (entry?.__pixelBugVoxelSnapshot) restoreVoxelModeModelSnapshot(entry.before);
    else if (entry?.__pixelBugVoxelPose) restoreVoxelModePoseHistory(entry.before);
    setStatus("Undid voxel edit.");
    return true;
  }
  function redoVoxelModeEdit() {
    if (!voxelModeRedoStack.length) { setStatus("No Voxel Mode edits to redo."); return false; }
    const entry = voxelModeRedoStack.pop();
    voxelModeUndoStack.push(entry);
    if (entry?.__pixelBugVoxelDiff) applyVoxelModeDiff(entry, "redo");
    else if (entry?.__pixelBugVoxelSnapshot) restoreVoxelModeModelSnapshot(entry.after);
    else if (entry?.__pixelBugVoxelPose) restoreVoxelModePoseHistory(entry.after);
    setStatus("Redid voxel edit.");
    return true;
  }
  function scheduleVoxelModePreviewDraw(options = {}) {
    if (!voxelModeScreen || voxelModel().turntable === true) return;
    voxelModePreviewDirty = true;
    if (voxelModeStaticPreviewFrame || voxelModePreviewTimer) return;
    if (voxelModePointerDown && voxelModeIsHeavy() && options.force !== true) return;
    const delay = Math.max(0, Number(options.delay) || 0);
    const run = () => {
      voxelModePreviewTimer = 0;
      voxelModeStaticPreviewFrame = requestAnimationFrame(() => {
        voxelModeStaticPreviewFrame = 0;
        if (voxelModeScreen && voxelModel().turntable !== true) {
          drawVoxelModePreview();
          voxelModePreviewDirty = false;
        }
      });
    };
    if (delay) voxelModePreviewTimer = setTimeout(run, delay);
    else run();
  }
  function voxelModeSetCube(x, y, z, cubeColor = color, cubeMaterial = voxelModel().activeMaterial, cubePartId = null, cubeBoneId = null, cubeWeights = undefined) {
    const model = voxelModel();
    if (x < 0 || y < 0 || z < 0 || x >= model.width || y >= model.height || z >= model.depth) return false;
    const nextColor = isHexColor(cubeColor) ? cubeColor.toLowerCase() : color;
    const map = voxelModeMap();
    const key = voxelModeKey(x, y, z);
    const nextMaterial = VOXEL_MODE_MATERIALS.includes(cubeMaterial) ? cubeMaterial : "matte";
    const previous = map.get(key);
    if (previous && voxelModePartLocked(previous.partId)) return false;
    const nextPartId = voxelModePartById(cubePartId)?.id || previous?.partId || voxelModeSelectedPart()?.id || model.parts[0].id;
    const nextBoneId = voxelModeBoneById(cubeBoneId)?.id || previous?.boneId || voxelModeBoneByPartId(nextPartId)?.id || voxelModeArmature().bones[0]?.id || "";
    const nextWeights = VoxelWeighting?.manual(cubeWeights === undefined ? previous?.weights : cubeWeights) || [];
    if (previous?.color === nextColor && (previous?.material || "matte") === nextMaterial && (previous?.partId || model.parts[0].id) === nextPartId && (previous?.boneId || "") === nextBoneId && (VoxelWeighting?.equal(previous?.weights, nextWeights) ?? true)) return false;
    voxelModeRememberBefore(key);
    const nextCube = { x, y, z, color: nextColor, material: nextMaterial, partId: nextPartId, boneId: nextBoneId, ...(nextWeights.length ? { weights: nextWeights } : {}) };
    map.set(key, nextCube);
    indexVoxelModeCube(nextCube);
    markVoxelModeChunkDirty(x, y, z);
    return true;
  }
  function voxelModeDeleteCube(x, y, z) {
    const map = voxelModeMap();
    const key = voxelModeKey(x, y, z);
    if (!map.has(key)) return false;
    voxelModeRememberBefore(key);
    const cube = map.get(key);
    if (cube && voxelModePartLocked(cube.partId)) return false;
    const deleted = map.delete(key);
    if (deleted && cube) { indexVoxelModeCube(cube, true); markVoxelModeChunkDirty(x, y, z); }
    return deleted;
  }
  function voxelModeGetCube(x, y, z) {
    return voxelModeMap().get(voxelModeKey(x, y, z)) || null;
  }
  function voxelModeSliceMax(plane = voxelModel().activePlane) {
    const model = voxelModel();
    return plane === "xy" ? model.depth - 1 : plane === "xz" ? model.height - 1 : model.width - 1;
  }
  function voxelModePlaneSize(plane = voxelModel().activePlane) {
    const model = voxelModel();
    if (plane === "xz") return { cols: model.width, rows: model.depth, colAxis: "x", rowAxis: "z" };
    if (plane === "yz") return { cols: model.depth, rows: model.height, colAxis: "z", rowAxis: "y" };
    return { cols: model.width, rows: model.height, colAxis: "x", rowAxis: "y" };
  }
  function voxelModeCoordFromCell(col, row) {
    const model = voxelModel();
    const slice = Math.max(0, Math.min(Number(model.activeSlice) || 0, voxelModeSliceMax(model.activePlane)));
    if (model.activePlane === "xz") return { x: col, y: slice, z: row };
    if (model.activePlane === "yz") return { x: slice, y: row, z: col };
    return { x: col, y: row, z: slice };
  }
  function voxelModeCellFromCoord(x, y, z) {
    const model = voxelModel();
    if (model.activePlane === "xz") return { col: x, row: z };
    if (model.activePlane === "yz") return { col: z, row: y };
    return { col: x, row: y };
  }
  function voxelModePlaneAxes(plane = voxelModel().activePlane) {
    if (plane === "xz") return { col: "x", row: "z", slice: "y" };
    if (plane === "yz") return { col: "z", row: "y", slice: "x" };
    return { col: "x", row: "y", slice: "z" };
  }
  function voxelModeAxisMax(axis, model = voxelModel()) {
    if (axis === "x") return model.width - 1;
    if (axis === "y") return model.height - 1;
    return model.depth - 1;
  }
  function voxelModeAxisDelta(axis, amount) {
    const delta = { x: 0, y: 0, z: 0 };
    delta[axis] = amount;
    return delta;
  }
  function voxelModeBrushDepth(model = voxelModel()) {
    return Math.max(1, Math.min(Math.round(Number(model.brushDepth) || 1), 12));
  }
  function voxelModeSliceRange(depth = voxelModeBrushDepth(), model = voxelModel()) {
    const max = voxelModeSliceMax(model.activePlane);
    const size = Math.max(1, Math.min(Math.round(Number(depth) || 1), max + 1));
    let start = Math.round(Number(model.activeSlice) || 0) - Math.floor((size - 1) / 2);
    let end = start + size - 1;
    if (start < 0) { end -= start; start = 0; }
    if (end > max) { start = Math.max(0, start - (end - max)); end = max; }
    return { start, end };
  }
  function voxelModeCoordsFromCellDepth(col, row, depth = voxelModeBrushDepth()) {
    const model = voxelModel();
    const axes = voxelModePlaneAxes(model.activePlane);
    const range = voxelModeSliceRange(depth, model);
    const coords = [];
    for (let slice = range.start; slice <= range.end; slice++) {
      const coord = { x: 0, y: 0, z: 0 };
      coord[axes.col] = col;
      coord[axes.row] = row;
      coord[axes.slice] = slice;
      coords.push(coord);
    }
    return coords;
  }
  function voxelModeSymmetryCoords(coord, model = voxelModel()) {
    const origin = normalizeVoxelOrigin(model.origin, model.width, model.height, model.depth);
    const axes = ["x", "y", "z"].filter(axis => model[`mirror${axis.toUpperCase()}`] === true);
    const coords = [coord];
    axes.forEach(axis => {
      const limit = voxelModeAxisMax(axis, model);
      const additions = [];
      coords.forEach(base => {
        const next = { ...base, [axis]: origin[axis] * 2 - base[axis] };
        if (next[axis] >= 0 && next[axis] <= limit) additions.push(next);
      });
      coords.push(...additions);
    });
    const seen = new Set();
    return coords.filter(item => {
      const key = voxelModeKey(item.x, item.y, item.z);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  function voxelModeApplyCoords(coords, action) {
    const model = voxelModel();
    let changed = false;
    coords.forEach(coord => {
      voxelModeSymmetryCoords(coord, model).forEach(item => {
        changed = action(item) || changed;
      });
    });
    return changed;
  }
  function voxelModeSliceLabel() {
    const model = voxelModel();
    const axis = model.activePlane === "xy" ? "Z" : model.activePlane === "xz" ? "Y" : "X";
    return `${axis} ${model.activeSlice}`;
  }
  function voxelModeSliceCubeCount(plane = voxelModel().activePlane, slice = voxelModel().activeSlice) {
    return voxelModeCounts().sliceCounts[plane]?.get(slice) || 0;
  }
  function voxelModeNearestOccupiedSlice(map, plane, preferred = 0) {
    const axes = voxelModePlaneAxes(plane);
    const slices = Array.from(new Set(Array.from(map.values(), cube => cube[axes.slice])));
    if (!slices.length) return Math.max(0, Math.round(Number(preferred) || 0));
    return slices.reduce((best, value) => Math.abs(value - preferred) < Math.abs(best - preferred) ? value : best, slices[0]);
  }
  function setVoxelModeSlice(nextSlice, message = "Voxel slice changed.") {
    const model = voxelModel();
    const next = Math.max(0, Math.min(Math.round(Number(nextSlice) || 0), voxelModeSliceMax(model.activePlane)));
    if (next === model.activeSlice) return false;
    model.activeSlice = next;
    rememberVoxelModeViewCanvas(model);
    renderVoxelMode();
    saveLocal();
    const sliceCount = voxelModeSliceCubeCount();
    const totalCount = voxelModeMap().size;
    const sliceText = sliceCount ? `${sliceCount} cube${sliceCount === 1 ? "" : "s"} on this slice` : totalCount === 1 ? "This slice is empty; 1 cube remains in the model" : `This slice is empty; ${totalCount} cubes remain in the model`;
    setStatus(`${message} ${voxelModeSliceLabel()}. ${sliceText}.`);
    return true;
  }
  function moveVoxelModeSlice(amount) {
    return setVoxelModeSlice(voxelModel().activeSlice + amount);
  }
  function voxelModeOccupiedSlices() {
    const axes = voxelModePlaneAxes(voxelModel().activePlane);
    return Array.from(new Set(Array.from(voxelModeMap().values(), cube => cube[axes.slice]))).sort((a, b) => a - b);
  }
  function moveVoxelModeOccupiedSlice(direction) {
    const slices = voxelModeOccupiedSlices();
    if (!slices.length) return setStatus("The current edit plane has no occupied slices.");
    const active = voxelModel().activeSlice;
    const next = direction < 0 ? [...slices].reverse().find(value => value < active) : slices.find(value => value > active);
    if (next == null) return setStatus(direction < 0 ? "No earlier occupied slice." : "No later occupied slice.");
    setVoxelModeSlice(next, "Moved to occupied slice");
  }
  function voxelModeOriginCell(model = voxelModel()) {
    const origin = normalizeVoxelOrigin(model.origin, model.width, model.height, model.depth);
    if (model.activePlane === "xz") return { col: origin.x, row: origin.z };
    if (model.activePlane === "yz") return { col: origin.z, row: origin.y };
    return { col: origin.x, row: origin.y };
  }
  function voxelModeOriginVisible(model = voxelModel()) {
    const origin = normalizeVoxelOrigin(model.origin, model.width, model.height, model.depth);
    if (model.activePlane === "xz") return origin.y === model.activeSlice;
    if (model.activePlane === "yz") return origin.x === model.activeSlice;
    return origin.z === model.activeSlice;
  }
  function alignVoxelModeViewsToOrigin(model = voxelModel()) {
    model.origin = normalizeVoxelOrigin(model.origin, model.width, model.height, model.depth);
    model.viewCanvases = defaultVoxelViewCanvases(model.width, model.height, model.depth, model.origin);
    model.activeSlice = Math.max(0, Math.min(model.activeSlice, voxelModeSliceMax(model.activePlane)));
  }
  function setVoxelModeOrigin(coord) {
    const model = voxelModel();
    const next = normalizeVoxelOrigin(coord, model.width, model.height, model.depth);
    const previous = normalizeVoxelOrigin(model.origin, model.width, model.height, model.depth);
    if (next.x === previous.x && next.y === previous.y && next.z === previous.z) return false;
    model.origin = next;
    model.turntable = false;
    alignVoxelModeViewsToOrigin(model);
    syncVoxelModeTurntableAngle();
    return true;
  }
  function setVoxelModeOriginFromCell(col, row) {
    const coord = voxelModeCoordFromCell(col, row);
    return setVoxelModeOrigin(coord);
  }
  function centerVoxelModeOrigin() {
    const model = voxelModel();
    syncVoxelModelFromMap();
    const before = cloneVoxelModeModel();
    const centered = defaultVoxelOrigin(model.width, model.height, model.depth);
    if (!setVoxelModeOrigin(centered)) {
      setStatus(`Origin is already centered at X ${centered.x}, Y ${centered.y}, Z ${centered.z}.`);
      return;
    }
    pushVoxelModeSnapshotHistory(before);
    renderVoxelMode();
    saveLocal();
    setStatus(`Origin centered at X ${centered.x}, Y ${centered.y}, Z ${centered.z}.`);
  }
  function voxelModeActiveCanvasIndex(model = voxelModel()) {
    return ((Math.round(Number(model.activeViewCanvas) || 0) % VOXEL_MODE_VIEW_LABELS.length) + VOXEL_MODE_VIEW_LABELS.length) % VOXEL_MODE_VIEW_LABELS.length;
  }
  function voxelModeActiveCanvasName(model = voxelModel()) {
    if (model.activePlane === "xz") return "Top/Bottom";
    if (model.activePlane === "yz") return "Side";
    return "Front/Back";
  }
  function voxelModeSelectionBoundsFromCells(start, end, depth = voxelModeBrushDepth()) {
    const model = voxelModel();
    if (!start || !end) return null;
    const axes = voxelModePlaneAxes(model.activePlane);
    const range = voxelModeSliceRange(depth, model);
    const min = { x: 0, y: 0, z: 0 };
    const max = { x: 0, y: 0, z: 0 };
    min[axes.col] = Math.min(start.col, end.col);
    max[axes.col] = Math.max(start.col, end.col);
    min[axes.row] = Math.min(start.row, end.row);
    max[axes.row] = Math.max(start.row, end.row);
    min[axes.slice] = range.start;
    max[axes.slice] = range.end;
    return { minX: min.x, minY: min.y, minZ: min.z, maxX: max.x, maxY: max.y, maxZ: max.z };
  }
  function voxelModeSelectionDimensions(box = voxelModeSelectionBox) {
    if (!box) return { width: 0, height: 0, depth: 0 };
    return { width: box.maxX - box.minX + 1, height: box.maxY - box.minY + 1, depth: box.maxZ - box.minZ + 1 };
  }
  function voxelModeSelectionKey(cube) {
    return VoxelFeatures?.key ? VoxelFeatures.key(cube) : voxelModeKey(cube.x, cube.y, cube.z);
  }
  function voxelModeSelectionContains(cube, box = voxelModeSelectionBox) {
    if (!box) return false;
    if (voxelModeSelectionKeys && box === voxelModeSelectionBox) return voxelModeSelectionKeys.has(voxelModeSelectionKey(cube));
    return cube.x >= box.minX && cube.x <= box.maxX && cube.y >= box.minY && cube.y <= box.maxY && cube.z >= box.minZ && cube.z <= box.maxZ;
  }
  function voxelModeSelectedCubes(box = voxelModeSelectionBox) {
    if (!box) return [];
    const items = [];
    voxelModeMap().forEach(cube => { if (voxelModeSelectionContains(cube, box)) items.push({ ...cube }); });
    return items;
  }
  function setVoxelModeSelectionCubes(cubes) {
    const items = Array.isArray(cubes) ? cubes : [];
    voxelModeSelectionBox = voxelModeBoxFromCubes(items);
    voxelModeSelectionKeys = items.length ? new Set(items.map(voxelModeSelectionKey)) : null;
    voxelModeSelectionDrag = null;
    updateVoxelModeSelectionControls();
    drawVoxelModeSlice();
    drawVoxelModePreview();
    return items.length;
  }
  function voxelModeSelectionCellRect(box = voxelModeSelectionBox, model = voxelModel()) {
    if (!box) return null;
    const axes = voxelModePlaneAxes(model.activePlane);
    const slice = Math.round(Number(model.activeSlice) || 0);
    if (slice < box[`min${axes.slice.toUpperCase()}`] || slice > box[`max${axes.slice.toUpperCase()}`]) return null;
    const colMin = box[`min${axes.col.toUpperCase()}`];
    const colMax = box[`max${axes.col.toUpperCase()}`];
    const rowMin = box[`min${axes.row.toUpperCase()}`];
    const rowMax = box[`max${axes.row.toUpperCase()}`];
    return { colMin, colMax, rowMin, rowMax };
  }
  function voxelModeSelectionCount(box = voxelModeSelectionBox) {
    if (!box) return 0;
    if (voxelModeSelectionKeys && box === voxelModeSelectionBox) return voxelModeSelectionKeys.size;
    let count = 0;
    voxelModeMap().forEach(cube => { if (voxelModeSelectionContains(cube, box)) count++; });
    return count;
  }
  function voxelModeSelectionText() {
    if (!voxelModeSelectionBox) return "No selection.";
    const dims = voxelModeSelectionDimensions();
    const count = voxelModeSelectionCount();
    const kind = voxelModeSelectionKeys ? "custom selection" : "box";
    return `${dims.width} × ${dims.height} × ${dims.depth} ${kind}, ${count} selected cube${count === 1 ? "" : "s"}.`;
  }
  function voxelModeSelectionFactsText(selectionCount = voxelModeSelectionCount()) {
    const map = voxelModeMap(); const hasSelection = selectionCount > 0; const count = hasSelection ? selectionCount : map.size; const subject = hasSelection ? "Selection" : "Model";
    if (!count) return hasSelection ? "Selection contains no painted voxels." : "Model is empty.";
    if (count > 20000 || (!voxelModeSelectionKeys && map.size > 100000)) {
      const dims = hasSelection ? voxelModeSelectionDimensions() : { width: voxelModel().width, height: voxelModel().height, depth: voxelModel().depth };
      return `${subject}: ${count} voxels • ${hasSelection ? "Selection box" : "Canvas"} ${dims.width}×${dims.height}×${dims.depth} • Detailed connectivity facts hidden for this large ${subject.toLowerCase()} to keep editing responsive.`;
    }
    const cubes = hasSelection ? (voxelModeSelectionKeys ? [...voxelModeSelectionKeys].map(key => map.get(key)).filter(Boolean) : voxelModeSelectedCubes()) : [...map.values()];
    const facts = VoxelFeatures?.facts?.(cubes); if (!facts?.bounds) return `${subject}: ${count} voxels.`; const b = facts.bounds; const center = facts.center || { x: 0, y: 0, z: 0 };
    const formatCoord = value => Number.isInteger(value) ? String(value) : Number(value).toFixed(1);
    return `${subject}: ${facts.count} voxel${facts.count === 1 ? "" : "s"} • Bounds ${facts.width}×${facts.height}×${facts.depth} • X ${b.minX}–${b.maxX}, Y ${b.minY}–${b.maxY}, Z ${b.minZ}–${b.maxZ} • ${facts.componentCount} connected region${facts.componentCount === 1 ? "" : "s"} • ${facts.surfaceCount} surface, ${facts.interiorCount} interior • Bounds center (${formatCoord(center.x)}, ${formatCoord(center.y)}, ${formatCoord(center.z)})`;
  }
  function updateVoxelModeSelectionControls() {
    if (voxelModeSelectionInfo) voxelModeSelectionInfo.textContent = voxelModeSelectionText();
    const selectionCount = voxelModeSelectionCount();
    if (voxelModeSelectionFacts) voxelModeSelectionFacts.textContent = voxelModeSelectionFactsText(selectionCount);
    const hasSelection = selectionCount > 0;
    const hasClipboard = Boolean(voxelModeSelectionClipboard?.cubes?.length);
    [voxelModeCopySelectionBtn, voxelModeDuplicateSelectionBtn, voxelModeDeleteSelectionBtn, voxelModeRecolorSelectionBtn, voxelModeClearSelectionBtn, voxelModeSelectConnectedBtn, voxelModeNudgeColNegBtn, voxelModeNudgeColPosBtn, voxelModeNudgeRowNegBtn, voxelModeNudgeRowPosBtn, voxelModeNudgeSliceNegBtn, voxelModeNudgeSlicePosBtn, voxelModeFlipXBtn, voxelModeFlipYBtn, voxelModeFlipZBtn, voxelModeRotateSelectionBtn, voxelModeScaleUpBtn, voxelModeScaleDownBtn, voxelModeTransformApplyBtn, voxelModeMirrorCopyXBtn, voxelModeMirrorCopyYBtn, voxelModeMirrorCopyZBtn, voxelModeSaveStampBtn].forEach(button => { if (button) button.disabled = !hasSelection; });
    if (voxelModeSelectAllBtn) voxelModeSelectAllBtn.disabled = voxelModeMap().size === 0 || selectionCount === voxelModeMap().size;
    if (voxelModeSelectColorBtn) voxelModeSelectColorBtn.disabled = voxelModeMap().size === 0;
    if (voxelModePasteSelectionBtn) voxelModePasteSelectionBtn.disabled = !hasClipboard;
    if (voxelModePasteStampBtn) voxelModePasteStampBtn.disabled = !selectedVoxelModeStamp();
    if (voxelModeDeleteStampBtn) voxelModeDeleteStampBtn.disabled = !selectedVoxelModeStamp();
    updateVoxelModeModifierPreviewInfo();
    renderVoxelModePartControls();
  }

  return {
    voxelModel, voxelModeKey, rebuildVoxelModeChunkIndex, voxelModeMap, markVoxelModeChunkDirty,
    voxelModeSortedCubes, voxelModeCounts, syncVoxelModelFromMap, invalidateVoxelModePreviewBlocks,
    clearVoxelModePreviewSchedule, voxelModeIsHeavy, voxelModeRememberBefore, beginVoxelModeEditHistory,
    pushVoxelModeDiffHistory, undoVoxelModeEdit, redoVoxelModeEdit, scheduleVoxelModePreviewDraw,
    voxelModeSetCube, voxelModeDeleteCube, voxelModeGetCube, voxelModeSliceMax, voxelModePlaneSize,
    voxelModeCoordFromCell, voxelModeCellFromCoord, voxelModePlaneAxes, voxelModeAxisMax, voxelModeAxisDelta,
    voxelModeBrushDepth, voxelModeCoordsFromCellDepth, voxelModeApplyCoords, voxelModeSliceLabel,
    voxelModeSliceCubeCount, setVoxelModeSlice, moveVoxelModeSlice, moveVoxelModeOccupiedSlice,
    voxelModeOriginCell, voxelModeOriginVisible, alignVoxelModeViewsToOrigin, setVoxelModeOriginFromCell,
    centerVoxelModeOrigin, voxelModeActiveCanvasIndex, voxelModeActiveCanvasName,
    voxelModeSelectionBoundsFromCells, voxelModeSelectionDimensions, voxelModeSelectionKey,
    voxelModeSelectedCubes, setVoxelModeSelectionCubes, voxelModeSelectionCellRect, voxelModeSelectionCount,
    voxelModeSelectionText, updateVoxelModeSelectionControls
  };
})();
