const {
  voxelModeStampCell, beginVoxelModeStroke, moveVoxelModeStroke, endVoxelModeStroke, copyVoxelModeSelection,
  pasteVoxelModeSelection, deleteVoxelModeSelection, recolorVoxelModeSelection, selectConnectedVoxelModeCubes,
  selectVoxelModeColor, duplicateVoxelModeSelection, mirrorCopyVoxelModeSelection, selectAllVoxelModeCubes,
  clearVoxelModeSelection, moveVoxelModeSelection, nudgeVoxelModeSelectionAxis, scaleVoxelModeSelection,
  applyVoxelModeExactTransform, voxelModeBoxFromCubes, voxelModeBoxBoundsFromCells, flipVoxelModeSelection,
  rotateVoxelModeSelection, renderVoxelModeStampList, selectedVoxelModeStamp, saveVoxelModeSelectionStamp,
  pasteVoxelModeStamp, deleteVoxelModeStamp, cleanVoxelModeModel
} = (() => {
  function applyStabilizedVoxelModeStroke(event, final = false) {
    const point = stabilizedVoxelPointerCell(event, final);
    if (!point || !voxelStabilizePointerState) return false;
    const previous = voxelStabilizePointerState.drawn;
    if (point.col === previous.col && point.row === previous.row) return false;
    const changed = voxelModeStampSegment(previous, point);
    voxelStabilizePointerState.drawn = { ...point };
    return changed;
  }
  function voxelModeStampCell(col, row) {
    const model = voxelModel();
    const tool = model.tool;
    const { cols, rows } = voxelModePlaneSize(model.activePlane);
    if (tool === "fill") return voxelModeFillSlice(col, row);
    if (tool === "origin") return setVoxelModeOriginFromCell(col, row);
    if (tool === "select") return false;
    const size = Math.max(1, Math.min(Number(model.brushSize) || 1, 6));
    const startCol = col - Math.floor((size - 1) / 2);
    const startRow = row - Math.floor((size - 1) / 2);
    let changed = false;
    for (let y = startRow; y < startRow + size; y++) for (let x = startCol; x < startCol + size; x++) {
      if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
      const coord = voxelModeCoordFromCell(x, y);
      if (tool === "erase") changed = voxelModeApplyCoords(voxelModeCoordsFromCellDepth(x, y), item => voxelModeDeleteCube(item.x, item.y, item.z)) || changed;
      else if (tool === "paint") changed = voxelModeApplyCoords(voxelModeCoordsFromCellDepth(x, y), item => voxelModeSetCube(item.x, item.y, item.z, color)) || changed;
      else if (tool === "pick") {
        const cube = voxelModeGetCube(coord.x, coord.y, coord.z);
        if (cube?.color) {
          color = cube.color;
          syncColorInputs(color);
          renderPalette();
          saveEditorPreferences();
          setStatus(`Picked ${cube.color}.`);
        }
        return false;
      }
    }
    return changed;
  }
  function voxelModeFillSlice(col, row) {
    const { cols, rows } = voxelModePlaneSize();
    const replacement = color.toLowerCase();
    let changed = false;
    const model = voxelModel();
    const axes = voxelModePlaneAxes(model.activePlane);
    voxelModeCoordsFromCellDepth(col, row).forEach(start => {
      const targetColor = voxelModeGetCube(start.x, start.y, start.z)?.color || null;
      if (targetColor === replacement) return;
      const queue = [[col, row]];
      const seen = new Set();
      while (queue.length) {
        const [cx, cy] = queue.shift();
        const key = `${cx},${cy}`;
        if (seen.has(key)) continue;
        seen.add(key);
        if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) continue;
        const coord = { x: 0, y: 0, z: 0 };
        coord[axes.col] = cx;
        coord[axes.row] = cy;
        coord[axes.slice] = start[axes.slice];
        const cube = voxelModeGetCube(coord.x, coord.y, coord.z);
        const cubeColor = cube?.color || null;
        if (cubeColor !== targetColor) continue;
        changed = voxelModeApplyCoords([coord], item => voxelModeSetCube(item.x, item.y, item.z, replacement)) || changed;
        queue.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
      }
    });
    return changed;
  }
  function beginVoxelModeSelection(cell) {
    voxelModeSelectionKeys = null;
    voxelModeSelectionDrag = { start: { ...cell }, end: { ...cell } };
    voxelModeSelectionBox = voxelModeSelectionBoundsFromCells(cell, cell);
    updateVoxelModeSelectionControls();
    return true;
  }
  function updateVoxelModeSelection(cell) {
    if (!voxelModeSelectionDrag) return false;
    voxelModeSelectionDrag.end = { ...cell };
    voxelModeSelectionBox = voxelModeSelectionBoundsFromCells(voxelModeSelectionDrag.start, voxelModeSelectionDrag.end);
    updateVoxelModeSelectionControls();
    return true;
  }
  function beginVoxelModeStroke(event) {
    const cell = voxelModeCanvasCell(event);
    if (!cell) return;
    const model = voxelModel();
    if (model.tool === "select") {
      voxelModePointerDown = true;
      voxelModeStrokeChanged = beginVoxelModeSelection(cell);
      drawVoxelModeSlice();
      voxelPaintCanvas?.setPointerCapture?.(event.pointerId);
      event.preventDefault();
      return;
    }
    if (voxelModePrimitiveTool(model.tool)) {
      voxelModePointerDown = true;
      voxelModeShapeDrag = { start: { ...cell }, end: { ...cell } };
      beginVoxelModeEditHistory();
      drawVoxelModeSlice();
      voxelPaintCanvas?.setPointerCapture?.(event.pointerId);
      event.preventDefault();
      return;
    }
    if (model.tool !== "pick") {
      beginVoxelModeEditHistory({ snapshot: model.tool === "origin" });
    }
    voxelModePointerDown = true;
    if (voxelModeStabilizedStrokeActive()) {
      const start = resetVoxelStabilizePointer(event);
      voxelModeStrokeChanged = start ? voxelModeStampCell(start.col, start.row) : false;
    } else voxelModeStrokeChanged = voxelModeStampCell(cell.col, cell.row);
    drawVoxelModeSliceChanges();
    scheduleVoxelModePreviewDraw();
    voxelPaintCanvas?.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  }
  function moveVoxelModeStroke(event) {
    if (!voxelModePointerDown) return;
    const model = voxelModel();
    if (model.tool === "select") {
      const cell = voxelModeCanvasCell(event);
      if (!cell) return;
      voxelModeStrokeChanged = updateVoxelModeSelection(cell) || voxelModeStrokeChanged;
      drawVoxelModeSlice();
      event.preventDefault();
      return;
    }
    if (voxelModePrimitiveTool(model.tool)) {
      const cell = voxelModeCanvasCell(event);
      if (!cell) return;
      voxelModeShapeDrag.end = { ...cell };
      drawVoxelModeSlice();
      event.preventDefault();
      return;
    }
    if (!["paint", "erase"].includes(model.tool)) return;
    if (voxelModeStabilizedStrokeActive()) {
      voxelModeStrokeChanged = applyStabilizedVoxelModeStroke(event) || voxelModeStrokeChanged;
    } else {
      const cell = voxelModeCanvasCell(event);
      if (!cell) return;
      voxelModeStrokeChanged = voxelModeStampCell(cell.col, cell.row) || voxelModeStrokeChanged;
    }
    drawVoxelModeSliceChanges();
    if (!voxelModeIsHeavy()) scheduleVoxelModePreviewDraw();
    event.preventDefault();
  }
  function endVoxelModeStroke(event) {
    if (!voxelModePointerDown) { resetVoxelStabilizePointer(); return; }
    if (voxelModeStabilizedStrokeActive() && event.type === "pointerup") {
      voxelModeStrokeChanged = applyStabilizedVoxelModeStroke(event, true) || voxelModeStrokeChanged;
      drawVoxelModeSliceChanges();
    }
    voxelModePointerDown = false;
    resetVoxelStabilizePointer();
    voxelPaintCanvas?.releasePointerCapture?.(event.pointerId);
    if (voxelModel().tool === "select") {
      voxelModeSelectionDrag = null;
      updateVoxelModeSelectionControls();
      drawVoxelModeSlice();
      setStatus(voxelModeSelectionBox ? `Voxel selection made: ${voxelModeSelectionText()}` : "Voxel selection cleared.");
      voxelModeStrokeChanged = false;
      return;
    }
    if (voxelModePrimitiveTool(voxelModel().tool)) {
      applyVoxelModePrimitive();
      voxelModeShapeDrag = null;
      voxelModeStrokeChanged = false;
      return;
    }
    if (voxelModeStrokeChanged) {
      pushVoxelModeDiffHistory();
      syncVoxelModelFromMap();
      syncVoxelModeControls();
      saveLocal();
      const model = voxelModel();
      const origin = normalizeVoxelOrigin(model.origin, model.width, model.height, model.depth);
      const actionText = model.tool === "erase" ? "Erased voxel slice." : model.tool === "fill" ? "Filled voxel slice." : model.tool === "origin" ? `Origin set to X ${origin.x}, Y ${origin.y}, Z ${origin.z}.` : "Painted voxel slice.";
      setStatus(actionText);
      scheduleVoxelModePreviewDraw({ force: true, delay: voxelModeIsHeavy() ? 180 : 0 });
    }
    voxelModeStrokeBefore = null;
    voxelModeSnapshotBefore = null;
    voxelModeStrokeChanged = false;
  }
  function finishVoxelModeSelectionEdit(changed, message) {
    if (!changed) {
      voxelModeStrokeBefore = null;
      voxelModeSnapshotBefore = null;
      setStatus("Selection did not change any voxels.");
      return;
    }
    pushVoxelModeDiffHistory();
    syncVoxelModelFromMap();
    renderVoxelMode();
    saveLocal();
    setStatus(message);
    scheduleVoxelModePreviewDraw({ force: true, delay: voxelModeIsHeavy() ? 180 : 0 });
  }
  function copyVoxelModeSelection() {
    const box = voxelModeSelectionBox;
    const cubes = voxelModeSelectedCubes(box);
    if (!box || !cubes.length) return setStatus("Select some voxels before copying.");
    const dims = voxelModeSelectionDimensions(box);
    voxelModeSelectionClipboard = {
      width: dims.width,
      height: dims.height,
      depth: dims.depth,
      cubes: cubes.map(cube => ({ x: cube.x - box.minX, y: cube.y - box.minY, z: cube.z - box.minZ, color: cube.color, material: cube.material || "matte", partId: cube.partId || voxelModeParts()[0].id, boneId: cube.boneId || "", ...(cube.weights?.length ? { weights: clone(cube.weights) } : {}) }))
    };
    updateVoxelModeSelectionControls();
    setStatus(`Copied ${cubes.length} selected voxel${cubes.length === 1 ? "" : "s"}.`);
  }
  function pasteVoxelModeSelection() {
    const clip = voxelModeSelectionClipboard;
    if (!clip?.cubes?.length) return setStatus("Copy a voxel selection before pasting.");
    const model = voxelModel();
    const origin = normalizeVoxelOrigin(model.origin, model.width, model.height, model.depth);
    const base = voxelModeSelectionBox ? { x: voxelModeSelectionBox.minX, y: voxelModeSelectionBox.minY, z: voxelModeSelectionBox.minZ } : origin;
    beginVoxelModeEditHistory();
    let changed = false;
    let pasted = 0;
    clip.cubes.forEach(cube => {
      const x = base.x + cube.x;
      const y = base.y + cube.y;
      const z = base.z + cube.z;
      if (x < 0 || y < 0 || z < 0 || x >= model.width || y >= model.height || z >= model.depth) return;
      changed = voxelModeSetCube(x, y, z, cube.color, cube.material, cube.partId, cube.boneId, cube.weights) || changed;
      pasted++;
    });
    if (pasted) {
      voxelModeSelectionBox = { minX: base.x, minY: base.y, minZ: base.z, maxX: Math.min(model.width - 1, base.x + clip.width - 1), maxY: Math.min(model.height - 1, base.y + clip.height - 1), maxZ: Math.min(model.depth - 1, base.z + clip.depth - 1) };
      voxelModeSelectionKeys = null;
    }
    finishVoxelModeSelectionEdit(changed, `Pasted ${pasted} voxel${pasted === 1 ? "" : "s"}.`);
  }
  function deleteVoxelModeSelection() {
    const cubes = voxelModeSelectedCubes();
    if (!cubes.length) return setStatus("Select some voxels before deleting.");
    beginVoxelModeEditHistory();
    let changed = false;
    cubes.forEach(cube => { changed = voxelModeDeleteCube(cube.x, cube.y, cube.z) || changed; });
    finishVoxelModeSelectionEdit(changed, `Deleted ${cubes.length} selected voxel${cubes.length === 1 ? "" : "s"}.`);
  }
  function recolorVoxelModeSelection() {
    const cubes = voxelModeSelectedCubes();
    if (!cubes.length) return setStatus("Select some voxels before recoloring.");
    beginVoxelModeEditHistory();
    let changed = false;
    cubes.forEach(cube => { changed = voxelModeSetCube(cube.x, cube.y, cube.z, color, cube.material, cube.partId) || changed; });
    finishVoxelModeSelectionEdit(changed, `Recolored ${cubes.length} selected voxel${cubes.length === 1 ? "" : "s"}.`);
  }
  function selectConnectedVoxelModeCubes() {
    const seed = voxelModeSelectedCubes()[0];
    if (!seed) return setStatus("Select one voxel before choosing Connected.");
    const cubes = VoxelFeatures?.connected ? VoxelFeatures.connected(voxelModeSortedCubes(), seed) : [seed];
    setVoxelModeSelectionCubes(cubes);
    setStatus(`Selected ${cubes.length} connected voxel${cubes.length === 1 ? "" : "s"}.`);
  }
  function selectVoxelModeColor() {
    const seed = voxelModeSelectedCubes()[0];
    const target = seed?.color || color;
    const cubes = VoxelFeatures?.byColor ? VoxelFeatures.byColor(voxelModeSortedCubes(), target) : voxelModeSortedCubes().filter(cube => cube.color === target);
    if (!cubes.length) return setStatus(`No voxels use ${target}.`);
    setVoxelModeSelectionCubes(cubes);
    setStatus(`Selected ${cubes.length} voxel${cubes.length === 1 ? "" : "s"} using ${target}.`);
  }
  function duplicateVoxelModeSelection() {
    const cubes = voxelModeSelectedCubes();
    const model = voxelModel();
    if (!cubes.length) return setStatus("Select some voxels before duplicating.");
    const axis = voxelModePlaneAxes(model.activePlane).col;
    const values = cubes.map(cube => cube[axis]);
    const span = Math.max(...values) - Math.min(...values) + 1;
    const offsets = [span, -span, span + 1, -(span + 1)];
    const map = voxelModeMap();
    const offset = offsets.find(amount => cubes.every(cube => {
      const next = { ...cube, [axis]: cube[axis] + amount };
      return voxelModeTargetInBounds(next, model) && !map.has(voxelModeKey(next.x, next.y, next.z));
    }));
    if (!offset) return setStatus("The selection has no empty room to duplicate on the current canvas axis.");
    beginVoxelModeEditHistory();
    let changed = false;
    const added = cubes.map(cube => ({ ...cube, [axis]: cube[axis] + offset }));
    added.forEach(cube => { changed = voxelModeSetCube(cube.x, cube.y, cube.z, cube.color, cube.material, cube.partId, cube.boneId, cube.weights) || changed; });
    setVoxelModeSelectionCubes(added);
    finishVoxelModeSelectionEdit(changed, `Duplicated ${added.length} voxel${added.length === 1 ? "" : "s"}.`);
  }
  function voxelModeTransformPivotPoint() {
    const model = voxelModel();
    const mode = voxelModeTransformPivotSelect?.value || "selection";
    if (mode === "origin") return normalizeVoxelOrigin(model.origin, model.width, model.height, model.depth);
    if (mode === "part") return { ...voxelModeSelectedPart().pivot };
    const box = voxelModeSelectionBox;
    return box ? { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2, z: (box.minZ + box.maxZ) / 2 } : normalizeVoxelOrigin(model.origin, model.width, model.height, model.depth);
  }
  function mirrorCopyVoxelModeSelection(axis) {
    const cubes = voxelModeSelectedCubes();
    const model = voxelModel();
    if (!cubes.length) return setStatus("Select some voxels before making a mirror copy.");
    const mirrored = VoxelFeatures?.mirror ? VoxelFeatures.mirror(cubes, axis, model.origin) : [];
    const added = mirrored.filter(cube => voxelModeTargetInBounds(cube, model));
    if (!added.length) return setStatus("The mirror copy falls outside the model bounds.");
    beginVoxelModeEditHistory();
    let changed = false;
    added.forEach(cube => { changed = voxelModeSetCube(cube.x, cube.y, cube.z, cube.color, cube.material, cube.partId, cube.boneId, cube.weights) || changed; });
    setVoxelModeSelectionCubes(added);
    finishVoxelModeSelectionEdit(changed, `Mirrored ${added.length} voxel${added.length === 1 ? "" : "s"} across ${axis.toUpperCase()}.`);
  }
  function selectAllVoxelModeCubes() {
    const map = voxelModeMap();
    const box = VoxelFeatures?.bounds ? VoxelFeatures.bounds(map.values()) : voxelModeBoxFromCubes(Array.from(map.values()));
    if (!box) return setStatus("There are no voxels to select.");
    voxelModeSelectionBox = box;
    voxelModeSelectionKeys = null;
    voxelModeSelectionDrag = null;
    updateVoxelModeSelectionControls();
    drawVoxelModeSlice();
    drawVoxelModePreview();
    setStatus(`Selected all ${map.size} voxel${map.size === 1 ? "" : "s"}.`);
  }
  function clearVoxelModeSelection() {
    voxelModeSelectionBox = null;
    voxelModeSelectionKeys = null;
    voxelModeSelectionDrag = null;
    updateVoxelModeSelectionControls();
    drawVoxelModeSlice();
    drawVoxelModePreview();
    setStatus("Voxel selection cleared.");
  }
  function moveVoxelModeSelection(dx, dy, dz, options = {}) {
    const box = voxelModeSelectionBox;
    const cubes = voxelModeSelectedCubes(box);
    const model = voxelModel();
    if (!box || !cubes.length) { if (options.silent !== true) setStatus("Select some voxels before moving."); return false; }
    const irregular = Boolean(voxelModeSelectionKeys);
    const nextBox = { minX: box.minX + dx, minY: box.minY + dy, minZ: box.minZ + dz, maxX: box.maxX + dx, maxY: box.maxY + dy, maxZ: box.maxZ + dz };
    if (nextBox.minX < 0 || nextBox.minY < 0 || nextBox.minZ < 0 || nextBox.maxX >= model.width || nextBox.maxY >= model.height || nextBox.maxZ >= model.depth) { if (options.silent !== true) setStatus("Selection cannot move outside the model bounds."); return false; }
    if (options.record !== false) beginVoxelModeEditHistory();
    let changed = false;
    cubes.forEach(cube => { changed = voxelModeDeleteCube(cube.x, cube.y, cube.z) || changed; });
    cubes.forEach(cube => { changed = voxelModeSetCube(cube.x + dx, cube.y + dy, cube.z + dz, cube.color, cube.material, cube.partId, cube.boneId, cube.weights) || changed; });
    voxelModeSelectionBox = nextBox;
    voxelModeSelectionKeys = irregular ? new Set(cubes.map(cube => voxelModeKey(cube.x + dx, cube.y + dy, cube.z + dz))) : null;
    if (options.record !== false) finishVoxelModeSelectionEdit(changed, `Moved ${cubes.length} selected voxel${cubes.length === 1 ? "" : "s"}.`);
    else if (changed) { syncVoxelModelFromMap(); drawVoxelModeSlice(); syncVoxelModeControls(); drawVoxelModePreview(); }
    return changed;
  }
  function nudgeVoxelModeSelection(dx, dy, dz) {
    return moveVoxelModeSelection(dx, dy, dz);
  }
  function nudgeVoxelModeSelectionAxis(kind, amount) {
    const axes = voxelModePlaneAxes(voxelModel().activePlane);
    const axis = kind === "row" ? axes.row : kind === "slice" ? axes.slice : axes.col;
    const delta = voxelModeAxisDelta(axis, amount);
    nudgeVoxelModeSelection(delta.x, delta.y, delta.z);
  }
  function scaleVoxelModeSelection(factor) {
    const box = voxelModeSelectionBox;
    const cubes = voxelModeSelectedCubes(box);
    const model = voxelModel();
    if (!box || !cubes.length) return setStatus("Select some voxels before scaling.");
    const scaled = new Map();
    if (factor > 1) {
      cubes.forEach(cube => {
        const bx = box.minX + (cube.x - box.minX) * 2;
        const by = box.minY + (cube.y - box.minY) * 2;
        const bz = box.minZ + (cube.z - box.minZ) * 2;
        for (let z = 0; z < 2; z++) for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
          const next = { x: bx + x, y: by + y, z: bz + z, color: cube.color, material: cube.material, partId: cube.partId, boneId: cube.boneId, ...(cube.weights?.length ? { weights: clone(cube.weights) } : {}) };
          scaled.set(voxelModeKey(next.x, next.y, next.z), next);
        }
      });
    } else {
      cubes.forEach(cube => {
        const next = { x: box.minX + Math.floor((cube.x - box.minX) / 2), y: box.minY + Math.floor((cube.y - box.minY) / 2), z: box.minZ + Math.floor((cube.z - box.minZ) / 2), color: cube.color, material: cube.material, partId: cube.partId, boneId: cube.boneId, ...(cube.weights?.length ? { weights: clone(cube.weights) } : {}) };
        scaled.set(voxelModeKey(next.x, next.y, next.z), next);
      });
    }
    const nextCubes = Array.from(scaled.values());
    if (nextCubes.some(cube => cube.x < 0 || cube.y < 0 || cube.z < 0 || cube.x >= model.width || cube.y >= model.height || cube.z >= model.depth)) return setStatus("Scaled selection would leave the model bounds.");
    beginVoxelModeEditHistory({ snapshot: true });
    cubes.forEach(cube => voxelModeDeleteCube(cube.x, cube.y, cube.z));
    nextCubes.forEach(cube => voxelModeSetCube(cube.x, cube.y, cube.z, cube.color, cube.material, cube.partId, cube.boneId, cube.weights));
    setVoxelModeSelectionCubes(nextCubes);
    const changed = pushVoxelModeDiffHistory();
    syncVoxelModelFromMap();
    renderVoxelMode();
    if (changed) saveLocal();
    setStatus(factor > 1 ? "Scaled selected voxels up two times." : "Scaled selected voxels down one half.");
  }
  function applyVoxelModeExactTransform() {
    const snap = Math.max(1, Math.min(Math.round(Number(voxelModeTransformSnapSelect?.value) || 1), 4));
    const snapValue = value => Math.round((Number(value) || 0) / snap) * snap;
    const dx = snapValue(voxelModeTransformXInput?.value);
    const dy = snapValue(voxelModeTransformYInput?.value);
    const dz = snapValue(voxelModeTransformZInput?.value);
    if (!dx && !dy && !dz) return setStatus("Enter an X, Y, or Z movement amount.");
    if (moveVoxelModeSelection(dx, dy, dz)) {
      if (voxelModeTransformXInput) voxelModeTransformXInput.value = "0";
      if (voxelModeTransformYInput) voxelModeTransformYInput.value = "0";
      if (voxelModeTransformZInput) voxelModeTransformZInput.value = "0";
    }
  }
  function voxelModePrimitiveTool(tool = voxelModel().tool) {
    return ["box", "line", "sphere", "cylinder"].includes(tool);
  }
  function voxelModeAxisBounds(box, axis) {
    const key = axis.toUpperCase();
    return { min: box[`min${key}`], max: box[`max${key}`] };
  }
  function voxelModeBoxFromCubes(cubes) {
    if (!cubes.length) return null;
    return cubes.reduce((box, cube) => ({
      minX: Math.min(box.minX, cube.x), minY: Math.min(box.minY, cube.y), minZ: Math.min(box.minZ, cube.z),
      maxX: Math.max(box.maxX, cube.x), maxY: Math.max(box.maxY, cube.y), maxZ: Math.max(box.maxZ, cube.z)
    }), { minX: Infinity, minY: Infinity, minZ: Infinity, maxX: -Infinity, maxY: -Infinity, maxZ: -Infinity });
  }
  function voxelModeUniqueCoords(coords) {
    const seen = new Set();
    return coords.filter(coord => {
      const key = voxelModeKey(coord.x, coord.y, coord.z);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  function voxelModeLineCells(start, end) {
    const cells = [];
    let x0 = start.col;
    let y0 = start.row;
    const x1 = end.col;
    const y1 = end.row;
    const dx = Math.abs(x1 - x0);
    const sx = x0 < x1 ? 1 : -1;
    const dy = -Math.abs(y1 - y0);
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    while (true) {
      cells.push({ col: x0, row: y0 });
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
    return cells;
  }
  function voxelModeCenteredRange(center, size, max) {
    const safeSize = Math.max(1, Math.min(Math.round(Number(size) || 1), max + 1));
    let start = Math.round(Number(center) || 0) - Math.floor((safeSize - 1) / 2);
    let end = start + safeSize - 1;
    if (start < 0) { end -= start; start = 0; }
    if (end > max) { start = Math.max(0, start - (end - max)); end = max; }
    return { start, end };
  }
  function voxelModeSphereBoundsFromCells(start, end) {
    const model = voxelModel();
    if (!start || !end) return null;
    const axes = voxelModePlaneAxes(model.activePlane);
    const colStart = Math.min(start.col, end.col);
    const colEnd = Math.max(start.col, end.col);
    const rowStart = Math.min(start.row, end.row);
    const rowEnd = Math.max(start.row, end.row);
    const colSize = colEnd - colStart + 1;
    const rowSize = rowEnd - rowStart + 1;
    const sliceRange = voxelModeCenteredRange(model.activeSlice, Math.max(colSize, rowSize), voxelModeAxisMax(axes.slice, model));
    const min = { x: 0, y: 0, z: 0 };
    const max = { x: 0, y: 0, z: 0 };
    min[axes.col] = colStart;
    max[axes.col] = colEnd;
    min[axes.row] = rowStart;
    max[axes.row] = rowEnd;
    min[axes.slice] = sliceRange.start;
    max[axes.slice] = sliceRange.end;
    return { minX: min.x, minY: min.y, minZ: min.z, maxX: max.x, maxY: max.y, maxZ: max.z };
  }
  function voxelModeBoxBoundsFromCells(start, end) {
    const model = voxelModel();
    if (!start || !end) return null;
    const axes = voxelModePlaneAxes(model.activePlane);
    const colStart = Math.min(start.col, end.col);
    const colEnd = Math.max(start.col, end.col);
    const rowStart = Math.min(start.row, end.row);
    const rowEnd = Math.max(start.row, end.row);
    const colSize = colEnd - colStart + 1;
    const rowSize = rowEnd - rowStart + 1;
    const sliceRange = voxelModeCenteredRange(model.activeSlice, Math.max(colSize, rowSize, voxelModeBrushDepth(model)), voxelModeAxisMax(axes.slice, model));
    const min = { x: 0, y: 0, z: 0 };
    const max = { x: 0, y: 0, z: 0 };
    min[axes.col] = colStart;
    max[axes.col] = colEnd;
    min[axes.row] = rowStart;
    max[axes.row] = rowEnd;
    min[axes.slice] = sliceRange.start;
    max[axes.slice] = sliceRange.end;
    return { minX: min.x, minY: min.y, minZ: min.z, maxX: max.x, maxY: max.y, maxZ: max.z };
  }
  function voxelModeSphereRadius(size) {
    const safeSize = Math.max(1, Math.round(Number(size) || 1));
    return safeSize <= 2 ? Math.max(0.5, safeSize / 2) : Math.max(0.5, (safeSize - 1) / 2);
  }
  function voxelModePrimitiveCoords(start, end, tool = voxelModel().tool) {
    const coords = [];
    if (!start || !end) return coords;
    if (tool === "line") {
      voxelModeLineCells(start, end).forEach(cell => coords.push(...voxelModeCoordsFromCellDepth(cell.col, cell.row)));
      return voxelModeUniqueCoords(coords);
    }
    const model = voxelModel();
    const box = tool === "sphere" ? voxelModeSphereBoundsFromCells(start, end) : voxelModeBoxBoundsFromCells(start, end);
    if (!box) return coords;
    const options = { hollow: model.shapeStyle === "hollow", thickness: model.shapeWall, axis: model.cylinderAxis };
    if (VoxelFeatures?.primitive) return VoxelFeatures.primitive(tool, box, options);
    for (let z = box.minZ; z <= box.maxZ; z++) for (let y = box.minY; y <= box.maxY; y++) for (let x = box.minX; x <= box.maxX; x++) coords.push({ x, y, z });
    return coords;
  }
  function applyVoxelModePrimitive() {
    const drag = voxelModeShapeDrag;
    const model = voxelModel();
    if (!drag || !voxelModePrimitiveTool(model.tool)) return false;
    const coords = voxelModePrimitiveCoords(drag.start, drag.end, model.tool);
    let changed = false;
    coords.forEach(coord => { changed = voxelModeApplyCoords([coord], item => voxelModeSetCube(item.x, item.y, item.z, color)) || changed; });
    const label = model.tool;
    voxelModeSelectionBox = voxelModeBoxFromCubes(coords);
    voxelModeSelectionKeys = null;
    voxelModeShapeDrag = null;
    finishVoxelModeSelectionEdit(changed, `Drew voxel ${label}.`);
    return changed;
  }
  function flipVoxelModeSelection(axis) {
    const box = voxelModeSelectionBox;
    const cubes = voxelModeSelectedCubes(box);
    if (!box || !cubes.length) return setStatus("Select some voxels before flipping.");
    const irregular = Boolean(voxelModeSelectionKeys);
    const pivot = voxelModeTransformPivotPoint();
    const flipped = cubes.map(cube => ({ ...cube, [axis]: Math.round(pivot[axis] * 2 - cube[axis]) }));
    const model = voxelModel();
    if (flipped.some(cube => !voxelModeTargetInBounds(cube, model))) return setStatus("Flipped selection would leave the model bounds.");
    beginVoxelModeEditHistory();
    let changed = false;
    cubes.forEach(cube => { changed = voxelModeDeleteCube(cube.x, cube.y, cube.z) || changed; });
    flipped.forEach(cube => { changed = voxelModeSetCube(cube.x, cube.y, cube.z, cube.color, cube.material, cube.partId, cube.boneId, cube.weights) || changed; });
    voxelModeSelectionBox = voxelModeBoxFromCubes(flipped);
    voxelModeSelectionKeys = irregular ? new Set(flipped.map(voxelModeSelectionKey)) : null;
    finishVoxelModeSelectionEdit(changed, `Flipped selected voxels on ${axis.toUpperCase()}.`);
  }
  function rotateVoxelModeSelection() {
    const box = voxelModeSelectionBox;
    const cubes = voxelModeSelectedCubes(box);
    const model = voxelModel();
    if (!box || !cubes.length) return setStatus("Select some voxels before rotating.");
    const axes = voxelModePlaneAxes(model.activePlane);
    const pivot = voxelModeTransformPivotPoint();
    const irregular = Boolean(voxelModeSelectionKeys);
    const rotated = cubes.map(cube => {
      const next = { ...cube };
      const colOffset = cube[axes.col] - pivot[axes.col];
      const rowOffset = cube[axes.row] - pivot[axes.row];
      next[axes.col] = Math.round(pivot[axes.col] - rowOffset);
      next[axes.row] = Math.round(pivot[axes.row] + colOffset);
      return next;
    });
    if (rotated.some(cube => !voxelModeTargetInBounds(cube, model))) return setStatus("Rotated selection would leave the model bounds.");
    beginVoxelModeEditHistory();
    let changed = false;
    cubes.forEach(cube => { changed = voxelModeDeleteCube(cube.x, cube.y, cube.z) || changed; });
    rotated.forEach(cube => { changed = voxelModeSetCube(cube.x, cube.y, cube.z, cube.color, cube.material, cube.partId, cube.boneId, cube.weights) || changed; });
    voxelModeSelectionBox = voxelModeBoxFromCubes(rotated) || box;
    voxelModeSelectionKeys = irregular ? new Set(rotated.map(voxelModeSelectionKey)) : null;
    finishVoxelModeSelectionEdit(changed, "Rotated selected voxels 90 degrees.");
  }
  function renderVoxelModeStampList() {
    if (!voxelModeStampSelect) return;
    const model = voxelModel();
    const current = voxelModeStampSelect.value;
    voxelModeStampSelect.innerHTML = "";
    const stamps = Array.isArray(model.stamps) ? model.stamps : [];
    if (!stamps.length) {
      const option = document.createElement("option");
      option.value = "";
      option.textContent = "No stamps saved";
      voxelModeStampSelect.appendChild(option);
      return;
    }
    stamps.forEach(stamp => {
      const option = document.createElement("option");
      option.value = stamp.id;
      option.textContent = `${stamp.name} (${stamp.width}×${stamp.height}×${stamp.depth})`;
      voxelModeStampSelect.appendChild(option);
    });
    if (stamps.some(stamp => stamp.id === current)) voxelModeStampSelect.value = current;
  }
  function selectedVoxelModeStamp() {
    const model = voxelModel();
    const stamps = Array.isArray(model.stamps) ? model.stamps : [];
    return stamps.find(stamp => stamp.id === voxelModeStampSelect?.value) || stamps[0] || null;
  }
  function saveVoxelModeSelectionStamp() {
    const box = voxelModeSelectionBox;
    const cubes = voxelModeSelectedCubes(box);
    if (!box || !cubes.length) return setStatus("Select some voxels before saving a stamp.");
    const dims = voxelModeSelectionDimensions(box);
    const model = voxelModel();
    const name = String(voxelModeStampNameInput?.value || `Stamp ${model.stamps.length + 1}`).trim().slice(0, 28) || `Stamp ${model.stamps.length + 1}`;
    const stamp = normalizeVoxelModeStamp({
      id: `stamp-${Date.now()}`,
      name,
      width: dims.width,
      height: dims.height,
      depth: dims.depth,
      cubes: cubes.map(cube => ({ x: cube.x - box.minX, y: cube.y - box.minY, z: cube.z - box.minZ, color: cube.color, material: cube.material || "matte", partId: cube.partId || voxelModeParts()[0].id, boneId: cube.boneId || "", ...(cube.weights?.length ? { weights: clone(cube.weights) } : {}) }))
    }, model.stamps.length);
    if (!stamp) return setStatus("Selection stamp could not be saved.");
    model.stamps = [stamp, ...(Array.isArray(model.stamps) ? model.stamps : [])].slice(0, 24);
    renderVoxelModeStampList();
    if (voxelModeStampSelect) voxelModeStampSelect.value = stamp.id;
    saveLocal();
    setStatus(`Saved voxel stamp ${stamp.name}.`);
  }
  function pasteVoxelModeStamp() {
    const stamp = selectedVoxelModeStamp();
    if (!stamp) return setStatus("Save a voxel stamp before pasting.");
    voxelModeSelectionClipboard = { width: stamp.width, height: stamp.height, depth: stamp.depth, cubes: stamp.cubes.map(cube => ({ ...cube })) };
    pasteVoxelModeSelection();
  }
  function deleteVoxelModeStamp() {
    const stamp = selectedVoxelModeStamp();
    if (!stamp) return setStatus("No voxel stamp selected.");
    const model = voxelModel();
    model.stamps = (Array.isArray(model.stamps) ? model.stamps : []).filter(item => item.id !== stamp.id);
    renderVoxelModeStampList();
    saveLocal();
    setStatus(`Deleted voxel stamp ${stamp.name}.`);
  }
  function cleanVoxelModeModel() {
    const map = voxelModeMap();
    if (!map.size) return setStatus("Voxel model is already empty.");
    const approved = window.confirm("Hollow the model by permanently deleting fully enclosed voxels? Undo remains available, but opening an exterior hole later may reveal empty space.");
    if (!approved) return setStatus("Hollow Interior cancelled.");
    syncVoxelModelFromMap();
    const before = cloneVoxelModeModel();
    let removed = 0;
    const next = new Map();
    map.forEach(cube => {
      const hidden = map.has(voxelModeKey(cube.x + 1, cube.y, cube.z)) && map.has(voxelModeKey(cube.x - 1, cube.y, cube.z)) && map.has(voxelModeKey(cube.x, cube.y + 1, cube.z)) && map.has(voxelModeKey(cube.x, cube.y - 1, cube.z)) && map.has(voxelModeKey(cube.x, cube.y, cube.z + 1)) && map.has(voxelModeKey(cube.x, cube.y, cube.z - 1));
      if (hidden) { removed++; return; }
      next.set(voxelModeKey(cube.x, cube.y, cube.z), { x: cube.x, y: cube.y, z: cube.z, color: cube.color.toLowerCase(), material: cube.material || "matte", partId: cube.partId || voxelModeParts()[0].id, boneId: cube.boneId || "", ...(cube.weights?.length ? { weights: clone(cube.weights) } : {}) });
    });
    voxelModeCubeMap = next;
    invalidateVoxelModePreviewBlocks();
    syncVoxelModelFromMap();
    if (!removed && voxelModeModelsMatch(before, voxelModel())) return setStatus("Voxel model has no fully enclosed cubes.");
    pushVoxelModeSnapshotHistory(before);
    renderVoxelMode();
    saveLocal();
    setStatus(`Hollowed the voxel model and removed ${removed} enclosed cube${removed === 1 ? "" : "s"}.`);
  }

  return {
    voxelModeStampCell, beginVoxelModeStroke, moveVoxelModeStroke, endVoxelModeStroke, copyVoxelModeSelection,
    pasteVoxelModeSelection, deleteVoxelModeSelection, recolorVoxelModeSelection, selectConnectedVoxelModeCubes,
    selectVoxelModeColor, duplicateVoxelModeSelection, mirrorCopyVoxelModeSelection, selectAllVoxelModeCubes,
    clearVoxelModeSelection, moveVoxelModeSelection, nudgeVoxelModeSelectionAxis, scaleVoxelModeSelection,
    applyVoxelModeExactTransform, voxelModeBoxFromCubes, voxelModeBoxBoundsFromCells, flipVoxelModeSelection,
    rotateVoxelModeSelection, renderVoxelModeStampList, selectedVoxelModeStamp, saveVoxelModeSelectionStamp,
    pasteVoxelModeStamp, deleteVoxelModeStamp, cleanVoxelModeModel
  };
})();
