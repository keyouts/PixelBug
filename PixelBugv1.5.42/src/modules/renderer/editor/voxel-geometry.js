const {
  updateVoxelModeModifierPreviewInfo, refreshVoxelModeModifierPreview, drawVoxelModeModifierPreview,
  applyVoxelModeArrayModifier, applyVoxelModeRadialModifier, applyVoxelModeNoiseModifier,
  applyVoxelModeHollowModifier, voxelModeBindingColor, voxelModeCameraPoint, voxelModeIsoPoint,
  voxelModeFaceNormal, voxelModeNormalDepth, voxelModeCubeFace, voxelModeSurfaceFaceDescriptors,
  voxelModePreviewCornerBounds, voxelModePreviewTransform, voxelModeScreenPoints, drawVoxelModePoly
} = (() => {
  // Module state
  const VOXEL_MODE_MODIFIER_PREVIEW_SOURCE_LIMIT = 8000;
  const VOXEL_MODE_MODIFIER_PREVIEW_DRAW_LIMIT = 1400;

  // Model modifiers
  function voxelModeModifierCubes() {
    const selected = voxelModeSelectedCubes();
    return selected.length ? selected : voxelModeSortedCubes();
  }
  function activeVoxelModeModifierKind() {
    const tab = document.querySelector('[data-voxel-tab-group="modifier"][aria-selected="true"]');
    return ["array", "radial", "noise", "hollow"].includes(tab?.dataset?.voxelTabTarget) ? tab.dataset.voxelTabTarget : "array";
  }
  function buildVoxelModeModifierPreview(kind = activeVoxelModeModifierKind(), force = false) {
    const sourceCount = voxelModeSelectionBox ? voxelModeSelectionCount() : voxelModeMap().size; const model = voxelModel();
    if (!sourceCount) return VoxelFeatures.modifierPreview(kind, [], [], {});
    if (!force && sourceCount > VOXEL_MODE_MODIFIER_PREVIEW_SOURCE_LIMIT) return { kind, sourceCount, source: [], added: [], removed: [], moves: [], tooLarge: true, summary: `Preview hidden for ${sourceCount} source voxels to keep the editor responsive. Apply and Undo remain available.` };
    const source = voxelModeModifierCubes();
    return VoxelFeatures.modifierPreview(kind, source, voxelModeSortedCubes(), {
      width: model.width, height: model.height, depth: model.depth,
      origin: normalizeVoxelOrigin(model.origin, model.width, model.height, model.depth),
      selectionScoped: Boolean(voxelModeSelectionBox),
      axis: voxelModeArrayAxisSelect?.value, count: kind === "radial" ? voxelModeRadialCountInput?.value : voxelModeArrayCountInput?.value,
      spacing: Math.max(1, Math.min(Math.round(Number(voxelModeArraySpacingInput?.value) || 4), MAX_VOXEL_MODE_CANVAS_DIMENSION)),
      amount: voxelModeNoiseAmountInput?.value, thickness: voxelModeHollowThicknessInput?.value, noiseSeed: voxelModeNoisePreviewSeed
    });
  }
  function updateVoxelModeModifierPreviewInfo(force = false) {
    const model = voxelModel(); const cacheKey = `${activeVoxelModeModifierKind()}:${model.width}:${model.height}:${model.depth}:${model.origin?.x}:${model.origin?.y}:${model.origin?.z}`; const cached = voxelModeModifierPreviewPlan;
    if (force || !cached || cached.box !== voxelModeSelectionBox || cached.keys !== voxelModeSelectionKeys || cached.key !== cacheKey) voxelModeModifierPreviewPlan = { box: voxelModeSelectionBox, keys: voxelModeSelectionKeys, key: cacheKey, plan: buildVoxelModeModifierPreview() };
    const plan = voxelModeModifierPreviewPlan.plan; if (voxelModeModifierPreviewInfo) voxelModeModifierPreviewInfo.textContent = plan.summary; return plan;
  }
  function refreshVoxelModeModifierPreview() {
    updateVoxelModeModifierPreviewInfo(true);
    drawVoxelModePreview();
  }
  function voxelModeModifierPreviewVisible() {
    const card = voxelModeArrayBtn?.closest?.(".voxel-modifier-card");
    if (!card || card.hidden) return false;
    if (voxelToolWorkspaceOverlay && !voxelToolWorkspaceOverlay.hidden) return voxelToolWorkspaceOverlay.dataset.activeWorkspace === "modifiers";
    return card.getClientRects().length > 0;
  }
  function drawVoxelModeModifierPreview(transform, model, angle, yaw, pitch) {
    if (!voxelModeModifierPreviewVisible()) return;
    const plan = updateVoxelModeModifierPreviewInfo();
    if (plan.tooLarge || (!plan.added.length && !plan.removed.length)) return;
    const map = voxelModeMap();
    const unique = (cubes, skipExisting = false) => {
      const seen = new Set();
      const result = [];
      for (const cube of cubes) {
        const key = voxelModeKey(cube.x, cube.y, cube.z);
        if (seen.has(key) || (skipExisting && map.has(key))) continue;
        seen.add(key);
        result.push(cube);
        if (result.length >= VOXEL_MODE_MODIFIER_PREVIEW_DRAW_LIMIT) break;
      }
      return result;
    };
    const additions = unique(plan.added, true);
    const removals = plan.kind === "hollow" ? [] : unique(plan.removed, false);
    const faceNames = ["bottom", "back", "right", "front", "left", "top"];
    const drawGhosts = (cubes, removing) => {
      const faces = [];
      cubes.forEach(cube => faceNames.forEach(faceName => {
        const face = voxelModeCubeFace(cube, faceName, model, angle);
        if (voxelModeNormalDepth(face.normal, yaw, pitch) > 1e-5) faces.push(face);
      }));
      faces.sort((a, b) => a.depth - b.depth);
      const dark = isDarkTheme();
      const fill = removing ? (dark ? "rgba(255,110,110,0.22)" : "rgba(210,45,45,0.18)") : (dark ? "rgba(110,235,185,0.22)" : "rgba(20,145,105,0.18)");
      const stroke = removing ? (dark ? "rgba(255,145,145,0.9)" : "rgba(170,30,30,0.86)") : (dark ? "rgba(145,255,210,0.9)" : "rgba(10,115,82,0.86)");
      faces.forEach(face => drawVoxelModePoly(voxelModePreviewCtx, face.points, fill, transform, { stroke, lineWidth: Math.max(1, transform.scale * 0.8) }));
    };
    drawGhosts(removals, true);
    drawGhosts(additions, false);
  }
  function applyVoxelModeArrayModifier() {
    const source = voxelModeModifierCubes();
    const model = voxelModel();
    if (!source.length) return setStatus("Paint or select voxels before applying an array.");
    const axis = ["x", "y", "z"].includes(voxelModeArrayAxisSelect?.value) ? voxelModeArrayAxisSelect.value : "x";
    const count = Math.max(2, Math.min(Math.round(Number(voxelModeArrayCountInput?.value) || 2), 12));
    const spacing = Math.max(1, Math.min(Math.round(Number(voxelModeArraySpacingInput?.value) || 4), MAX_VOXEL_MODE_CANVAS_DIMENSION));
    const preview = source.length <= VOXEL_MODE_MODIFIER_PREVIEW_SOURCE_LIMIT ? buildVoxelModeModifierPreview("array", true) : null;
    beginVoxelModeEditHistory({ snapshot: true });
    let changed = false;
    const added = [];
    if (preview) preview.added.forEach(next => {
      changed = voxelModeSetCube(next.x, next.y, next.z, next.color, next.material, next.partId, next.boneId, next.weights) || changed;
      added.push(next);
    });
    else for (let copy = 1; copy < count; copy++) source.forEach(cube => {
      const next = { ...cube, [axis]: cube[axis] + spacing * copy };
      if (!voxelModeTargetInBounds(next, model)) return;
      changed = voxelModeSetCube(next.x, next.y, next.z, next.color, next.material, next.partId, next.boneId, next.weights) || changed;
      added.push(next);
    });
    const recorded = pushVoxelModeDiffHistory();
    syncVoxelModelFromMap();
    if (added.length && voxelModeSelectionBox) voxelModeSelectionBox = voxelModeBoxFromCubes([...source, ...added]);
    renderVoxelMode();
    if (recorded || changed) saveLocal();
    setStatus(`Applied a ${count}-copy ${axis.toUpperCase()} array and placed ${added.length} voxel${added.length === 1 ? "" : "s"}.`);
  }
  function applyVoxelModeRadialModifier() {
    const source = voxelModeModifierCubes();
    const model = voxelModel();
    if (!source.length) return setStatus("Paint or select voxels before applying a radial array.");
    const count = Math.max(2, Math.min(Math.round(Number(voxelModeRadialCountInput?.value) || 4), 16));
    const origin = normalizeVoxelOrigin(model.origin, model.width, model.height, model.depth);
    const preview = source.length <= VOXEL_MODE_MODIFIER_PREVIEW_SOURCE_LIMIT ? buildVoxelModeModifierPreview("radial", true) : null;
    beginVoxelModeEditHistory({ snapshot: true });
    let changed = false;
    const added = [];
    if (preview) preview.added.forEach(next => {
      changed = voxelModeSetCube(next.x, next.y, next.z, next.color, next.material, next.partId, next.boneId, next.weights) || changed;
      added.push(next);
    });
    else for (let copy = 1; copy < count; copy++) {
      const angle = copy / count * Math.PI * 2;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      source.forEach(cube => {
        const dx = cube.x - origin.x;
        const dz = cube.z - origin.z;
        const next = { ...cube, x: Math.round(origin.x + dx * cos - dz * sin), z: Math.round(origin.z + dx * sin + dz * cos) };
        if (!voxelModeTargetInBounds(next, model)) return;
        changed = voxelModeSetCube(next.x, next.y, next.z, next.color, next.material, next.partId, next.boneId, next.weights) || changed;
        added.push(next);
      });
    }
    const recorded = pushVoxelModeDiffHistory();
    syncVoxelModelFromMap();
    if (added.length && voxelModeSelectionBox) voxelModeSelectionBox = voxelModeBoxFromCubes([...source, ...added]);
    renderVoxelMode();
    if (recorded || changed) saveLocal();
    setStatus(`Applied a ${count}-copy radial array around the model origin.`);
  }
  function applyVoxelModeNoiseModifier() {
    const source = voxelModeModifierCubes();
    const model = voxelModel();
    if (!source.length) return setStatus("Paint or select voxels before applying noise.");
    const amount = Math.max(1, Math.min(Number(voxelModeNoiseAmountInput?.value) || 15, 100)) / 100;
    const preview = source.length <= VOXEL_MODE_MODIFIER_PREVIEW_SOURCE_LIMIT ? buildVoxelModeModifierPreview("noise", true) : null;
    beginVoxelModeEditHistory({ snapshot: true });
    let changed = false;
    const moved = [];
    if (preview) preview.moves.forEach(move => {
      voxelModeDeleteCube(move.from.x, move.from.y, move.from.z);
      changed = voxelModeSetCube(move.to.x, move.to.y, move.to.z, move.to.color, move.to.material, move.to.partId, move.to.boneId, move.to.weights) || changed;
      moved.push(move.to);
    });
    else source.forEach(cube => {
      if (Math.random() > amount * 0.45) return;
      const offsets = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
      const offset = offsets[Math.floor(Math.random() * offsets.length)];
      const next = { ...cube, x: cube.x + offset[0], y: cube.y + offset[1], z: cube.z + offset[2] };
      if (!voxelModeTargetInBounds(next, model)) return;
      voxelModeDeleteCube(cube.x, cube.y, cube.z);
      changed = voxelModeSetCube(next.x, next.y, next.z, next.color, next.material, next.partId, next.boneId, next.weights) || changed;
      moved.push(next);
    });
    const recorded = pushVoxelModeDiffHistory();
    syncVoxelModelFromMap();
    if (moved.length && voxelModeSelectionBox) voxelModeSelectionBox = voxelModeBoxFromCubes(voxelModeModifierCubes());
    voxelModeNoisePreviewSeed = (voxelModeNoisePreviewSeed + 1) >>> 0 || 1;
    renderVoxelMode();
    if (recorded || changed) saveLocal();
    setStatus(`Applied noise and displaced ${moved.length} voxel${moved.length === 1 ? "" : "s"}.`);
  }
  function applyVoxelModeHollowModifier() {
    const source = voxelModeModifierCubes();
    if (!source.length) return setStatus("Paint or select voxels before hollowing.");
    const thickness = Math.max(1, Math.min(Math.round(Number(voxelModeHollowThicknessInput?.value) || 1), 8));
    let removable;
    if (source.length <= VOXEL_MODE_MODIFIER_PREVIEW_SOURCE_LIMIT) removable = buildVoxelModeModifierPreview("hollow", true).removed;
    else {
      const sourceKeys = new Set(source.map(cube => voxelModeKey(cube.x, cube.y, cube.z)));
      const map = voxelModeMap();
      removable = source.filter(cube => [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]].every(direction => {
        for (let step = 1; step <= thickness; step++) {
          const key = voxelModeKey(cube.x + direction[0] * step, cube.y + direction[1] * step, cube.z + direction[2] * step);
          if (!map.has(key) || (voxelModeSelectionBox && !sourceKeys.has(key))) return false;
        }
        return true;
      }));
    }
    if (!removable.length) return setStatus(`No interior voxels were deeper than the ${thickness}-voxel wall.`);
    beginVoxelModeEditHistory({ snapshot: true });
    removable.forEach(cube => voxelModeDeleteCube(cube.x, cube.y, cube.z));
    const changed = pushVoxelModeDiffHistory();
    syncVoxelModelFromMap();
    renderVoxelMode();
    if (changed) saveLocal();
    setStatus(`Hollowed the target with a ${thickness}-voxel wall and removed ${removable.length} voxel${removable.length === 1 ? "" : "s"}.`);
  }
  // Binding colors
  function voxelModeBindingColor(boneId) {
    const boneIds = new Set(voxelModeArmatureBones().map(bone => bone.id));
    if (!boneIds.has(boneId)) return "#ff00cc";
    const palette = ["#ef5350", "#42a5f5", "#66bb6a", "#ab47bc", "#ffa726", "#26a69a", "#ec407a", "#7e57c2", "#8d6e63", "#78909c", "#d4e157", "#29b6f6"];
    let hash = 0;
    for (let index = 0; index < boneId.length; index++) hash = ((hash << 5) - hash + boneId.charCodeAt(index)) | 0;
    return palette[Math.abs(hash) % palette.length];
  }
  function voxelModeCubeRigPartId(cube) {
    return voxelModeBoneById(cube?.boneId)?.partId || cube?.partId || voxelModeParts()[0].id;
  }
  // Preview geometry
  function voxelModeCameraPoint(x, y, z, model, yaw = voxelModeCameraAngles(model).yaw, pitch = voxelModeCameraAngles(model).pitch) {
    const dx = x - model.width / 2;
    const dy = y - model.height / 2;
    const dz = z - model.depth / 2;
    const cosYaw = Math.cos(yaw);
    const sinYaw = Math.sin(yaw);
    const rx = dx * cosYaw - dz * sinYaw;
    const rz = dx * sinYaw + dz * cosYaw;
    const cosPitch = Math.cos(pitch);
    const sinPitch = Math.sin(pitch);
    const py = dy * cosPitch - rz * sinPitch;
    const depth = dy * sinPitch + rz * cosPitch;
    const distance = Math.max(model.width, model.height, model.depth) * 2.8 + 16;
    const perspective = model.projection === "perspective" ? distance / Math.max(distance * 0.38, distance - depth) : 1;
    return {
      x: rx * 24 * perspective,
      y: py * 24 * perspective,
      depth
    };
  }
  function voxelModeIsoPoint(x, y, z, model, _tileW = 24, _tileH = 13, _cubeH = 17, angle = voxelModeYawAngle(model)) {
    return voxelModeCameraPoint(x, y, z, model, angle, voxelModeCameraAngles(model).pitch);
  }
  function voxelModeCubePoints(cube, model, angle = voxelModeYawAngle(model)) {
    const w = Math.max(1, Number(cube.w) || 1);
    const h = Math.max(1, Number(cube.h) || 1);
    const d = Math.max(1, Number(cube.d) || 1);
    const project = (x, y, z) => {
      const point = voxelModeCubeTransformPoint(cube, { x, y, z }, model.rigPreview !== false);
      return voxelModeIsoPoint(point.x, point.y, point.z, model, 24, 13, 17, angle);
    };
    return {
      a: project(cube.x, cube.y, cube.z),
      b: project(cube.x + w, cube.y, cube.z),
      c: project(cube.x + w, cube.y, cube.z + d),
      d: project(cube.x, cube.y, cube.z + d),
      e: project(cube.x, cube.y + h, cube.z),
      f: project(cube.x + w, cube.y + h, cube.z),
      g: project(cube.x + w, cube.y + h, cube.z + d),
      h: project(cube.x, cube.y + h, cube.z + d)
    };
  }
  function voxelModeFaceDepth(points) {
    return points.reduce((sum, point) => sum + point.depth, 0) / Math.max(1, points.length);
  }
  function voxelModeFaceNormal(faceName) {
    return {
      bottom: { x: 0, y: -1, z: 0 },
      back: { x: 0, y: 0, z: -1 },
      right: { x: 1, y: 0, z: 0 },
      front: { x: 0, y: 0, z: 1 },
      left: { x: -1, y: 0, z: 0 },
      top: { x: 0, y: 1, z: 0 }
    }[faceName] || { x: 0, y: 1, z: 0 };
  }
  function voxelModeNormalDepth(normal, yaw, pitch) {
    const rz = normal.x * Math.sin(yaw) + normal.z * Math.cos(yaw);
    return normal.y * Math.sin(pitch) + rz * Math.cos(pitch);
  }
  function voxelModeLightSettings(model = voxelModel()) {
    const presets = {
      studio: { yaw: model.lightYaw, pitch: model.lightPitch, ambient: model.ambient, tint: "#ffffff", tintWeight: 0 },
      sunset: { yaw: model.lightYaw, pitch: model.lightPitch, ambient: model.ambient, tint: "#ff9a62", tintWeight: 0.14 },
      game: { yaw: model.lightYaw, pitch: model.lightPitch, ambient: Math.max(model.ambient, 52), tint: "#d8ebff", tintWeight: 0.08 },
      unlit: { yaw: 0, pitch: 0, ambient: 100, tint: "#ffffff", tintWeight: 0 }
    };
    return presets[model.lightingPreset] || presets.studio;
  }
  function voxelModeLightVector(model = voxelModel()) {
    const light = voxelModeLightSettings(model);
    const yaw = voxelAngle(light.yaw);
    const pitch = voxelAngle(light.pitch);
    return { x: Math.sin(yaw) * Math.cos(pitch), y: -Math.sin(pitch), z: Math.cos(yaw) * Math.cos(pitch) };
  }
  function voxelModeFaceOcclusion(cube, faceName) {
    if (voxelModel().ambientOcclusion === false) return 0;
    const map = voxelModeMap();
    const axes = {
      top: [[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]],
      bottom: [[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]],
      front: [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0]],
      back: [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0]],
      left: [[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]],
      right: [[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]
    }[faceName] || [];
    return axes.reduce((count, offset) => count + Number(map.has(voxelModeKey(cube.x + offset[0], cube.y + offset[1], cube.z + offset[2]))), 0);
  }
  function voxelModeFaceFill(cube, faceName, normal, depth, model = voxelModel()) {
    const activeWeightBone = model.bindingView === true ? voxelModeSelectedBone() : null;
    const displayColor = activeWeightBone ? VoxelWeighting.heatColor(VoxelWeighting.selectedWeight(voxelModeCubeInfluences(cube, voxelModeCubeCenter(cube)), activeWeightBone.id)) : model.bindingView === true ? voxelModeBindingColor(cube.boneId) : cube.color;
    const [r, g, b] = hexToRgb(displayColor);
    const material = VOXEL_MODE_MATERIALS.includes(cube.material) ? cube.material : "matte";
    const light = voxelModeLightSettings(model);
    const vector = voxelModeLightVector(model);
    const diffuse = Math.max(0, normal.x * vector.x + normal.y * vector.y + normal.z * vector.z);
    const ambient = Math.max(0.05, Math.min(Number(light.ambient) / 100, 1));
    const occlusion = Math.max(0.68, 1 - voxelModeFaceOcclusion(cube, faceName) * 0.065);
    let intensity = material === "unlit" || model.lightingPreset === "unlit" ? 1 : (ambient + (1 - ambient) * diffuse) * occlusion;
    if (material === "metal") intensity = Math.min(1.25, intensity * 0.88 + Math.pow(diffuse, 6) * 0.48);
    if (material === "glow") intensity = 1.18;
    const tint = hexToRgb(light.tint);
    const tintWeight = material === "glow" ? 0.18 : light.tintWeight;
    let red = r * intensity * (1 - tintWeight) + tint[0] * tintWeight;
    let green = g * intensity * (1 - tintWeight) + tint[1] * tintWeight;
    let blue = b * intensity * (1 - tintWeight) + tint[2] * tintWeight;
    if (material === "metal") { red = red * 0.9 + 24; green = green * 0.94 + 26; blue = blue + 32; }
    if (model.depthFog === true) {
      const maxDepth = Math.max(1, Math.hypot(model.width, model.height, model.depth));
      const fog = Math.max(0, Math.min(0.32, 0.16 - depth / maxDepth * 0.16));
      const fogColor = isDarkTheme() ? [24,24,28] : [238,238,242];
      red = red * (1 - fog) + fogColor[0] * fog;
      green = green * (1 - fog) + fogColor[1] * fog;
      blue = blue * (1 - fog) + fogColor[2] * fog;
    }
    const clamp = value => Math.max(0, Math.min(255, Math.round(value)));
    const alpha = (material === "glass" ? 0.46 : 1) * voxelModePartOpacity(cube.partId);
    return { fill: `rgba(${clamp(red)}, ${clamp(green)}, ${clamp(blue)}, ${alpha})`, alpha, material };
  }
  function voxelModeCubeFaceCenter(cube, faceName) {
    const width = Math.max(1, Number(cube?.w) || 1);
    const height = Math.max(1, Number(cube?.h) || 1);
    const depth = Math.max(1, Number(cube?.d) || 1);
    const center = { x: Number(cube?.x) + width / 2, y: Number(cube?.y) + height / 2, z: Number(cube?.z) + depth / 2 };
    if (faceName === "left") center.x = Number(cube?.x);
    if (faceName === "right") center.x = Number(cube?.x) + width;
    if (faceName === "bottom") center.y = Number(cube?.y);
    if (faceName === "top") center.y = Number(cube?.y) + height;
    if (faceName === "back") center.z = Number(cube?.z);
    if (faceName === "front") center.z = Number(cube?.z) + depth;
    return center;
  }
  // Visible surfaces
  const voxelFaceCorners = {
    bottom: ["a","b","c","d"], back: ["a","e","f","b"],
    right: ["b","f","g","c"], front: ["c","g","h","d"],
    left: ["d","h","e","a"], top: ["e","f","g","h"]
  };
  function voxelModeCubeFace(cube, faceName, model, angle = voxelModeYawAngle(model), pointCache = null, cullPitch = null) {
    const center = voxelModeCubeFaceCenter(cube, faceName);
    const editNormal = voxelModeFaceNormal(faceName);
    const normal = voxelModeCubeTransformNormal(cube, editNormal, model.rigPreview !== false, center);
    if (cullPitch !== null && voxelModeNormalDepth(normal, angle, cullPitch) <= 1e-5) return null;
    let p = pointCache?.get(cube);
    if (!p) {
      p = voxelModeCubePoints(cube, model, angle);
      pointCache?.set(cube, p);
    }
    const points = (voxelFaceCorners[faceName] || voxelFaceCorners.top).map(key => p[key]);
    const depth = voxelModeFaceDepth(points);
    const style = voxelModeFaceFill(cube, faceName, normal, depth, model);
    return { points, ...style, cube, faceName, normal, editNormal, depth };
  }
  function voxelModeChunkFaceDescriptors(chunkKey) {
    const map = voxelModeMap();
    if (!voxelModeChunkIndex) rebuildVoxelModeChunkIndex();
    const faces = [];
    const keys = voxelModeChunkIndex.get(chunkKey) || new Set();
    keys.forEach(key => {
      const cube = map.get(key);
      if (!cube) return;
      if (!voxelModePartVisible(cube.partId)) return;
      const visible = (dx, dy, dz) => {
        const neighbor = map.get(voxelModeKey(cube.x + dx, cube.y + dy, cube.z + dz));
        if (!neighbor || !voxelModePartVisible(neighbor.partId)) return true;
        if (voxelModel().deformationMode === "smooth") return false;
        return (neighbor.partId || voxelModeParts()[0].id) !== (cube.partId || voxelModeParts()[0].id) || (neighbor.boneId || "") !== (cube.boneId || "");
      };
      if (visible(0, -1, 0)) faces.push({ cube, faceName: "bottom" });
      if (visible(0, 0, -1)) faces.push({ cube, faceName: "back" });
      if (visible(1, 0, 0)) faces.push({ cube, faceName: "right" });
      if (visible(0, 0, 1)) faces.push({ cube, faceName: "front" });
      if (visible(-1, 0, 0)) faces.push({ cube, faceName: "left" });
      if (visible(0, 1, 0)) faces.push({ cube, faceName: "top" });
    });
    return faces;
  }
  function voxelModeSurfaceFaceDescriptors() {
    if (voxelModeSurfaceFacesCache) return voxelModeSurfaceFacesCache;
    if (!voxelModeChunkIndex) rebuildVoxelModeChunkIndex();
    if (!voxelModeChunkFacesCache.size) voxelModeChunkIndex.forEach((_keys, chunkKey) => voxelModeDirtyChunks.add(chunkKey));
    voxelModeDirtyChunks.forEach(chunkKey => {
      if (!voxelModeChunkIndex.has(chunkKey)) voxelModeChunkFacesCache.delete(chunkKey);
      else voxelModeChunkFacesCache.set(chunkKey, voxelModeChunkFaceDescriptors(chunkKey));
    });
    voxelModeDirtyChunks.clear();
    voxelModeSurfaceFacesCache = Array.from(voxelModeChunkFacesCache.values()).flat();
    return voxelModeSurfaceFacesCache;
  }
  function voxelModePreviewCornerBounds(model, yaw = voxelModeYawAngle(model), pitch = voxelModeCameraAngles(model).pitch) {
    const posed = !(typeof voxelModePoseModeActive === "function" && voxelModePoseModeActive()) && voxelModeMap().size <= VOXEL_MODE_DRAFT_CUBE_LIMIT && model.rigPreview !== false && voxelModeParts().some(part => Math.abs(part.translation.x) + Math.abs(part.translation.y) + Math.abs(part.translation.z) + Math.abs(part.rotation.x) + Math.abs(part.rotation.y) + Math.abs(part.rotation.z) + Math.abs(part.scale.x - 1) + Math.abs(part.scale.y - 1) + Math.abs(part.scale.z - 1) > 0.0001);
    let sourcePoints = [];
    if (posed) {
      const partBounds = new Map();
      voxelModeMap().forEach(cube => {
        if (!voxelModePartVisible(cube.partId)) return;
        const rigKey = voxelModeBoneById(cube.boneId) ? `bone:${cube.boneId}` : `part:${cube.partId || voxelModeParts()[0].id}`;
        const box = partBounds.get(rigKey) || { minX: Infinity, minY: Infinity, minZ: Infinity, maxX: -Infinity, maxY: -Infinity, maxZ: -Infinity };
        box.minX = Math.min(box.minX, cube.x); box.minY = Math.min(box.minY, cube.y); box.minZ = Math.min(box.minZ, cube.z);
        box.maxX = Math.max(box.maxX, cube.x + 1); box.maxY = Math.max(box.maxY, cube.y + 1); box.maxZ = Math.max(box.maxZ, cube.z + 1);
        partBounds.set(rigKey, box);
      });
      partBounds.forEach((box, rigKey) => {
        [[box.minX,box.minY,box.minZ],[box.maxX,box.minY,box.minZ],[box.minX,box.maxY,box.minZ],[box.minX,box.minY,box.maxZ],[box.maxX,box.maxY,box.minZ],[box.maxX,box.minY,box.maxZ],[box.minX,box.maxY,box.maxZ],[box.maxX,box.maxY,box.maxZ]].forEach(point => {
          const source = { x: point[0], y: point[1], z: point[2] };
          const value = rigKey.startsWith("bone:") ? voxelModeBoneTransformPoint(source, rigKey.slice(5), true) : voxelModePartTransformPoint(source, rigKey.slice(5), true);
          sourcePoints.push([value.x, value.y, value.z]);
        });
      });
    }
    if (!sourcePoints.length) sourcePoints = [[0,0,0],[model.width,0,0],[0,model.height,0],[0,0,model.depth],[model.width,model.height,0],[model.width,0,model.depth],[0,model.height,model.depth],[model.width,model.height,model.depth]];
    const corners = sourcePoints.map(point => voxelModeCameraPoint(point[0], point[1], point[2], model, yaw, pitch));
    return corners.reduce((box, point) => ({ minX: Math.min(box.minX, point.x), minY: Math.min(box.minY, point.y), maxX: Math.max(box.maxX, point.x), maxY: Math.max(box.maxY, point.y) }), { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity });
  }
  function voxelModePreviewTransform(bounds, model = voxelModel()) {
    const pad = Math.max(34, Math.min(voxelModePreviewCanvas.width, voxelModePreviewCanvas.height) * 0.065);
    const fitScale = Math.min((voxelModePreviewCanvas.width - pad * 2) / Math.max(1, bounds.maxX - bounds.minX), (voxelModePreviewCanvas.height - pad * 2) / Math.max(1, bounds.maxY - bounds.minY));
    const scale = Math.max(0.08, Math.min(fitScale * (Number(model.cameraZoom) || 1), 12));
    return {
      scale,
      x: (voxelModePreviewCanvas.width - (bounds.maxX - bounds.minX) * scale) / 2 - bounds.minX * scale + (Number(model.cameraPanX) || 0),
      y: (voxelModePreviewCanvas.height - (bounds.maxY - bounds.minY) * scale) / 2 - bounds.minY * scale + (Number(model.cameraPanY) || 0)
    };
  }
  function voxelModeScreenPoints(points, transform) {
    return points.map(point => ({ x: transform.x + point.x * transform.scale, y: transform.y + point.y * transform.scale, depth: point.depth }));
  }
  function drawVoxelModePoly(targetCtx, points, fill, transform, options = {}) {
    const screenPoints = options.screenPoints || voxelModeScreenPoints(points, transform);
    targetCtx.save();
    targetCtx.globalAlpha = options.alpha == null ? 1 : options.alpha;
    targetCtx.beginPath();
    screenPoints.forEach((point, index) => {
      if (index === 0) targetCtx.moveTo(point.x, point.y);
      else targetCtx.lineTo(point.x, point.y);
    });
    targetCtx.closePath();
    targetCtx.fillStyle = fill;
    targetCtx.fill();
    if (options.stroke !== false) {
      targetCtx.strokeStyle = options.stroke || canvasInkColor();
      targetCtx.lineWidth = options.lineWidth || Math.max(0.75, transform.scale);
      targetCtx.stroke();
    }
    targetCtx.restore();
    return screenPoints;
  }

  return {
    updateVoxelModeModifierPreviewInfo, refreshVoxelModeModifierPreview, drawVoxelModeModifierPreview,
    applyVoxelModeArrayModifier, applyVoxelModeRadialModifier, applyVoxelModeNoiseModifier,
    applyVoxelModeHollowModifier, voxelModeBindingColor, voxelModeCameraPoint, voxelModeIsoPoint,
    voxelModeFaceNormal, voxelModeNormalDepth, voxelModeCubeFace, voxelModeSurfaceFaceDescriptors,
    voxelModePreviewCornerBounds, voxelModePreviewTransform, voxelModeScreenPoints, drawVoxelModePoly
  };
})();
