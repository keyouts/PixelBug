const {
  appendVoxelModeGreedyQuads, voxelModeGreedyQuads, packVoxelModeCubes, voxelModeQuadEditorPoints,
  voxelModeQuadExportPoints, voxelModeTriangleNormal, voxelModeMaterialName, buildVoxelModeOBJ,
  exportVoxelModeOBJ, alignVoxelBytes, buildVoxelModeGLB, voxelModeQuaternion, voxelModeMatrixDecompose,
  voxelModeTrsChanged, voxelModeGlbBytes, voxelModeExportBoneNames, voxelModeExportParentMap,
  voxelModeRigCubeQuads, voxelModeRigSurfaceDescriptors, voxelModeRigSurfaceQuads, voxelModeRigExportQuads,
  voxelModeRigMaterialKey, voxelModeRigMaterial, voxelModeExportArmatureNames, voxelModeExportPoint,
  voxelModeArmatureManifest, voxelModeBlenderScenePayload, buildVoxelModeBlenderScript,
  buildVoxelModeRiggedGLB, exportVoxelModeBlenderScript, voxelModeChunkBytes, buildVoxelModeVOX,
  buildVoxelModeSTL, exportVoxelModeGLB, exportVoxelModeVOX, exportVoxelModeSTL, voxelAngle,
  voxelPreviewExpansionEstimate, voxelPreviewStep, voxelPreviewSize, voxelPreviewGridBounds, cubeKey,
  voxelBrightnessDepth, voxelLandscapeDepth, voxelLayerThickness, voxelSampleColor, voxelPixels,
  mergeVoxelRects, updateVoxelLabels, drawVoxelPreview, openVoxelModal, closeVoxelModal
} = (() => {
  // Module state
  let voxelModeMeshRequest = 0;

  // Mesh export
  function appendVoxelModeGreedyQuads(...args) { return voxelMeshGeometry().appendVoxelModeGreedyQuads(...args); }
  function voxelModeGreedyQuads(...args) { return voxelMeshGeometry().voxelModeGreedyQuads(...args); }
  function packVoxelModeCubes(...args) { return voxelMeshGeometry().packVoxelModeCubes(...args); }
  function voxelModeGreedyQuadsAsync() {
    if (typeof Worker === "undefined" || voxelModeMap().size < 2000) return Promise.resolve(voxelModeGreedyQuads());
    const worker = new Worker("./workers/voxel-mesh-worker.js");
    const id = ++voxelModeMeshRequest;
    const cubes = Array.from(voxelModeMap().values()).filter(cube => voxelModePartVisible(cube.partId));
    const packed = packVoxelModeCubes(cubes);
    setStatus(`Building voxel mesh from ${cubes.length.toLocaleString()} cubes.`);
    return new Promise((resolve, reject) => {
      let settled = false;
      const finish = (error, quads) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        worker.terminate();
        if (error) reject(error);
        else resolve(quads);
      };
      const timeout = setTimeout(() => finish(new Error("Voxel mesh generation timed out. Reduce the visible cube count and try again.")), 30000);
      const receive = event => {
        if (event.data?.id !== id) return;
        if (!event.data?.ok || !Array.isArray(event.data.quads)) return finish(new Error(event.data?.error || "Voxel mesh generation failed."));
        finish(null, event.data.quads);
      };
      worker.addEventListener("message", receive);
      worker.addEventListener("error", () => finish(new Error("Voxel mesh worker stopped unexpectedly.")), { once: true });
      try {
        worker.postMessage({ id, ...packed.payload, deformationMode: voxelModel().deformationMode }, packed.transfer);
      } catch (error) {
        finish(error);
      }
    });
  }
  function voxelModeQuadEditorPoints(...args) { return voxelMeshGeometry().voxelModeQuadEditorPoints(...args); }
  function voxelModeQuadExportPoints(...args) { return voxelMeshGeometry().voxelModeQuadExportPoints(...args); }
  function voxelModeTriangleNormal(...args) { return voxelMeshGeometry().voxelModeTriangleNormal(...args); }
  function voxelModeMaterialName(...args) { return voxelMeshGeometry().voxelModeMaterialName(...args); }
  function buildVoxelModeOBJ(...args) { return voxelMeshFormats().buildVoxelModeOBJ(...args); }
  async function exportVoxelModeOBJ() {
    if (!voxelModeMap().size) return setStatus("Paint some voxels before exporting OBJ.");
    try {
      const quads = await voxelModeGreedyQuadsAsync();
      const data = buildVoxelModeOBJ(quads);
      const res = await window.pixelBug.saveFile({ title: "Export Voxel Mode OBJ", defaultPath: "pixel-bug-voxel-model.obj", filters: [{ name: "Wavefront OBJ", extensions: ["obj"] }], data: data.obj, extraFiles: [{ filename: "pixel-bug-voxel-model.mtl", data: data.mtl }] });
      setStatus(res.ok ? `Voxel OBJ exported with ${data.faceCount} visible faces merged into ${data.quadCount} quads and ${data.vertexCount} shared vertices.` : "Save cancelled.");
    } catch (error) {
      setStatus(error?.message || "Voxel OBJ export failed.");
    }
  }
  // Binary exports
  function alignVoxelBytes(...args) { return voxelMeshFormats().alignVoxelBytes(...args); }
  function buildVoxelModeGLB(...args) { return voxelMeshFormats().buildVoxelModeGLB(...args); }
  function voxelModeQuaternion(...args) { return voxelRigExports().voxelModeQuaternion(...args); }
  function voxelModeMatrixDecompose(...args) { return voxelRigExports().voxelModeMatrixDecompose(...args); }
  function voxelModeTrsChanged(...args) { return voxelRigExports().voxelModeTrsChanged(...args); }
  function voxelModeGlbBytes(...args) { return voxelMeshFormats().voxelModeGlbBytes(...args); }
  // Blender export
  function voxelModeExportBoneNames(...args) { return voxelRigExports().voxelModeExportBoneNames(...args); }
  function voxelModeExportParentMap(...args) { return voxelRigExports().voxelModeExportParentMap(...args); }
  function voxelModeRigCubeQuads(...args) { return voxelRigExports().voxelModeRigCubeQuads(...args); }
  function voxelModeRigSurfaceDescriptors(...args) { return voxelRigExports().voxelModeRigSurfaceDescriptors(...args); }
  function voxelModeRigSurfaceQuads(...args) { return voxelRigExports().voxelModeRigSurfaceQuads(...args); }
  function voxelModeRigExportQuads(...args) { return voxelRigExports().voxelModeRigExportQuads(...args); }
  function voxelModeRigMaterialKey(...args) { return voxelRigExports().voxelModeRigMaterialKey(...args); }
  function voxelModeRigMaterial(...args) { return voxelRigExports().voxelModeRigMaterial(...args); }
  function voxelModeExportArmatureNames(...args) { return voxelRigExports().voxelModeExportArmatureNames(...args); }
  function voxelModeExportPoint(...args) { return voxelRigExports().voxelModeExportPoint(...args); }
  function voxelModeArmatureManifest(...args) { return voxelRigExports().voxelModeArmatureManifest(...args); }
  function voxelModeBlenderScenePayload(...args) { return voxelRigExports().voxelModeBlenderScenePayload(...args); }
  function buildVoxelModeBlenderScript(...args) { return voxelRigExports().buildVoxelModeBlenderScript(...args); }
  function buildVoxelModeRiggedGLB(...args) { return voxelRigExports().buildVoxelModeRiggedGLB(...args); }
  async function exportVoxelModeBlenderScript(includeAnimation = false) {
    if (includeAnimation && voxelModeAnimationPlaying) return setStatus("Stop playback before exporting animation.");
    if (!voxelModeMap().size) return setStatus("Paint some voxels before exporting a Blender scene script.");
    const report = voxelModeArmatureReport();
    if (!report.bones.length) return setStatus("Add at least one bone before exporting a Blender scene script.");
    if (report.zeroLengthSegments.length) return setStatus("Move overlapping joints apart before exporting. Bone segments need length.");
    if (report.cycleParts.length) return setStatus("Remove circular bone parenting before exporting.");
    if (report.nonDeformAssignments) return setStatus("Reassign voxels that are bound to non-deforming bones before exporting.");
    const geometryMode = voxelModeBlenderGeometrySelect?.value === "cubes" ? "cubes" : "surface";
    if (includeAnimation) syncVoxelModeAnimationFrameFromModel();
    const data = buildVoxelModeBlenderScript(geometryMode, includeAnimation);
    if (data.byteLength > 240 * 1024 * 1024) return setStatus("This Blender scene script is too large. Choose Exposed Surface or reduce the voxel count.");
    const suffix = geometryMode === "cubes" ? "cubes" : "surface";
    const res = await window.pixelBug.saveFile({
      title: "Export PixelBug Bendybones Script",
      defaultPath: `pixelbug-bendybones-${includeAnimation ? "animation-" : ""}${suffix}.py`,
      filters: [{ name: "Blender Python Scene", extensions: ["py"] }],
      data: data.script
    });
    if (includeAnimation && res.ok) return setStatus("Blender animation script exported. Run it in Blender Scripting, then press Play. Recorded poses are keyed in FK; the live IK controls remain on the rig.");
    setStatus(res.ok ? `PixelBug Bendybones script exported with ${data.payload.bones.length} bone${data.payload.bones.length === 1 ? "" : "s"}, ${data.payload.cubes.length} voxel${data.payload.cubes.length === 1 ? "" : "s"}, and ${data.payload.materials.length} color material${data.payload.materials.length === 1 ? "" : "s"}. ${data.payload.ikChains.length ? `Includes ${data.payload.ikChains.length} live IK constraint${data.payload.ikChains.length === 1 ? "" : "s"}. ` : ""}In Blender, open the Scripting workspace, open the file, and choose Run Script.` : "Save cancelled.");
  }
  function voxelModeChunkBytes(...args) { return voxelMeshFormats().voxelModeChunkBytes(...args); }
  function buildVoxelModeVOX(...args) { return voxelMeshFormats().buildVoxelModeVOX(...args); }
  function buildVoxelModeSTL(...args) { return voxelMeshFormats().buildVoxelModeSTL(...args); }
  async function exportVoxelModeGLB() {
    if (!voxelModeMap().size) return setStatus("Paint some voxels before exporting GLB.");
    try {
      const quads = await voxelModeGreedyQuadsAsync();
      const data = buildVoxelModeGLB(quads);
      const res = await window.pixelBug.saveFile({ title: "Export Voxel Mode GLB", defaultPath: "pixel-bug-voxel-model.glb", filters: [{ name: "glTF Binary", extensions: ["glb"] }], data: bytesToBase64(data.bytes), encoding: "base64" });
      setStatus(res.ok ? `Voxel GLB exported with ${data.quadCount} merged quads across ${data.primitiveCount} material groups.` : "Save cancelled.");
    } catch (error) {
      setStatus(error?.message || "Voxel GLB export failed.");
    }
  }
  async function exportVoxelModeVOX() {
    if (!voxelModeMap().size) return setStatus("Paint some voxels before exporting VOX.");
    const bytes = buildVoxelModeVOX();
    await saveBase64("Export MagicaVoxel Model", "pixel-bug-voxel-model.vox", "MagicaVoxel Model", "vox", bytesToBase64(bytes));
  }
  async function exportVoxelModeSTL() {
    if (!voxelModeMap().size) return setStatus("Paint some voxels before exporting STL.");
    try {
      const quads = await voxelModeGreedyQuadsAsync();
      const data = buildVoxelModeSTL(quads);
      const res = await window.pixelBug.saveFile({ title: "Export Voxel Mode STL", defaultPath: "pixel-bug-voxel-model.stl", filters: [{ name: "Binary STL", extensions: ["stl"] }], data: bytesToBase64(data.bytes), encoding: "base64" });
      setStatus(res.ok ? `Voxel STL exported with ${data.triangleCount} triangles.` : "Save cancelled.");
    } catch (error) {
      setStatus(error?.message || "Voxel STL export failed.");
    }
  }
  // Voxel math
  function shadeHex(hex, amount) {
    const [r, g, b] = hexToRgb(hex);
    const clamp = value => Math.max(0, Math.min(255, Math.round(value)));
    return `rgb(${clamp(r + amount)}, ${clamp(g + amount)}, ${clamp(b + amount)})`;
  }
  function mixHex(hex, mix, weight) {
    const [r, g, b] = hexToRgb(hex);
    const [mr, mg, mb] = hexToRgb(mix);
    const clamp = value => Math.max(0, Math.min(255, Math.round(value)));
    return `rgb(${clamp(r * (1 - weight) + mr * weight)}, ${clamp(g * (1 - weight) + mg * weight)}, ${clamp(b * (1 - weight) + mb * weight)})`;
  }
  function voxelAngle(value) {
    return Number(value) * Math.PI / 180;
  }
  function voxelPreviewExpansionEstimate() {
    const baseDepth = Math.max(1, Math.round(Number(voxelDepthInput?.value) || 1));
    const mode = voxelDepthModeSelect?.value || "uniform";
    if (mode === "layers") {
      const visibleLayers = frame().layers.filter(item => item.visible).length;
      return Math.max(1, visibleLayers * voxelLayerThickness(visibleLayers, baseDepth));
    }
    if (mode === "landscape") return baseDepth + 4;
    return baseDepth;
  }
  function voxelPreviewStep(options = {}) { return options.preserveResolution === true ? 1 : VoxelFeatures?.previewStep ? VoxelFeatures.previewStep(projectWidth(), projectHeight(), voxelPreviewExpansionEstimate(), VOXEL_MODE_IMPORT_CUBE_BUDGET) : 1; }
  function voxelPreviewSize() {
    return Math.ceil(Math.max(projectWidth(), projectHeight()) / voxelPreviewStep());
  }
  function voxelPreviewGridBounds(options = {}) {
    const step = voxelPreviewStep(options);
    return {
      width: Math.max(1, Math.ceil(projectWidth() / step)),
      height: Math.max(1, Math.ceil(projectHeight() / step)),
      depth: Math.max(1, Math.round(Number(voxelDepthInput?.value) || 1))
    };
  }
  function cubeKey(cube) {
    return `${cube.x},${cube.y},${cube.z || 0},${cube.color},${cube.depth}`;
  }
  function voxelHasNeighbor(map, cube, dx, dy) {
    return map.has(`${cube.x + dx},${cube.y + dy},${cube.z || 0},${cube.color},${cube.depth}`);
  }
  function voxelBrightnessDepth(color, baseDepth, reverse = false) {
    const [r, g, b] = hexToRgb(color);
    const luminance = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
    const value = reverse ? 1 - luminance : luminance;
    return Math.max(1, Math.round(1 + value * Math.max(1, baseDepth - 1)));
  }
  function voxelLandscapeDepth(color, baseDepth) {
    const [r, g, b] = hexToRgb(color);
    const maxDepth = Math.max(2, baseDepth);
    const total = Math.max(1, r + g + b);
    const red = r / total;
    const green = g / total;
    const blue = b / total;
    const brightness = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
    let value = brightness;

    if (blue > 0.38 && blue > green * 1.1) value = 0.12 + brightness * 0.22;
    else if (green > 0.34 && green >= red * 0.8) value = 0.34 + brightness * 0.32;
    else if (red > 0.34 && green > 0.24 && blue < 0.28) value = 0.58 + brightness * 0.28;
    else if (Math.abs(red - green) < 0.08 && Math.abs(green - blue) < 0.08) value = 0.68 + brightness * 0.3;
    else value = 0.42 + brightness * 0.4;

    return Math.max(1, Math.min(maxDepth + 4, Math.round(1 + value * (maxDepth + 3))));
  }
  function voxelLayerThickness(layerCount, baseDepth) {
    return Math.max(1, Math.ceil(baseDepth / Math.max(1, layerCount)));
  }
  function voxelSampleColor(pixels, x, y, step) {
    if (step <= 1) return pixels[y]?.[x] || null;
    return window.PixelBugVoxelFeatures?.sampleColor(pixels, x, y, step) || null;
  }
  // Pixel cache
  function voxelPixels(options = {}) {
    const useCache = options.fresh !== true && options.merge !== false && options.preserveResolution !== true;
    if (useCache && voxelPixelCache) return voxelPixelCache;
    const step = voxelPreviewStep(options);
    const baseDepth = Number(voxelDepthInput.value);
    const layers = frame().layers.map((item, index) => ({ item, pixels: layerPlayablePixels(item, state.activeFrame, index) }));
    const mode = voxelDepthModeSelect.value;
    const cubes = [];

    if (mode === "layers") {
      const visibleLayers = layers.filter(record => record.item.visible);
      const slice = voxelLayerThickness(visibleLayers.length, baseDepth);
      visibleLayers.forEach((record, layerIndex) => {
        for (let y = 0; y < projectHeight(); y += step) {
          for (let x = 0; x < projectWidth(); x += step) {
            const colorValue = voxelSampleColor(record.pixels, x, y, step);
            if (!colorValue) continue;
            cubes.push({
              x: Math.floor(x / step),
              y: Math.floor(y / step),
              z: layerIndex * slice,
              w: 1,
              h: 1,
              color: colorValue,
              depth: slice
            });
          }
        }
      });
    } else {
      const source = new Map();
      layers.forEach(record => {
        if (!record.item.visible) return;
        for (let y = 0; y < projectHeight(); y += step) {
          for (let x = 0; x < projectWidth(); x += step) {
            const colorValue = voxelSampleColor(record.pixels, x, y, step);
            if (!colorValue) continue;
            source.set(`${Math.floor(x / step)},${Math.floor(y / step)}`, {
              x: Math.floor(x / step),
              y: Math.floor(y / step),
              z: 0,
              w: 1,
              h: 1,
              color: colorValue,
              depth: mode === "landscape" ? voxelLandscapeDepth(colorValue, baseDepth) : mode === "brightness" || mode === "brightness-reverse" ? voxelBrightnessDepth(colorValue, baseDepth, mode === "brightness-reverse") : baseDepth
            });
          }
        }
      });
      cubes.push(...source.values());
    }

    const result = options.merge === false ? cubes : voxelMergeInput.checked ? mergeVoxelRects(cubes) : cubes;
    if (useCache) {
      voxelPixelCache = result;
      voxelNeighborCache = null;
    }
    return result;
  }
  function mergeVoxelRects(cubes) {
    const byRow = new Map();
    cubes.forEach(cube => {
      const key = `${cube.y}|${cube.z || 0}|${cube.color}|${cube.depth}`;
      if (!byRow.has(key)) byRow.set(key, []);
      byRow.get(key).push(cube);
    });
    const strips = [];
    byRow.forEach(row => {
      row.sort((a, b) => a.x - b.x);
      let current = null;
      row.forEach(cube => {
        if (current && cube.x === current.x + current.w) current.w += 1;
        else {
          current = { ...cube, w: 1, h: 1 };
          strips.push(current);
        }
      });
    });
    strips.sort((a, b) => a.x - b.x || a.y - b.y || (a.z || 0) - (b.z || 0) || a.color.localeCompare(b.color) || a.depth - b.depth);
    const used = new Set();
    const merged = [];
    strips.forEach((strip, index) => {
      if (used.has(index)) return;
      const rect = { ...strip };
      used.add(index);
      for (let i = index + 1; i < strips.length; i++) {
        const next = strips[i];
        if (used.has(i)) continue;
        if (next.x === rect.x && next.w === rect.w && next.y === rect.y + rect.h && (next.z || 0) === (rect.z || 0) && next.color === rect.color && next.depth === rect.depth) {
          rect.h += 1;
          used.add(i);
        }
      }
      merged.push(rect);
    });
    return merged;
  }
  function refreshVoxelPreview() {
    voxelPixelCache = null;
    voxelNeighborCache = null;
    drawVoxelPreview();
  }
  function voxelTransform(x, y, z, size, depth, angleX, angleY, angleZ) {
    let px = x - size / 2;
    let py = y - size / 2;
    let pz = z - depth / 2;
    const cosZ = Math.cos(angleZ);
    const sinZ = Math.sin(angleZ);
    const zx = px * cosZ - py * sinZ;
    py = px * sinZ + py * cosZ;
    px = zx;
    const cosY = Math.cos(angleY);
    const sinY = Math.sin(angleY);
    const rx = px * cosY + pz * sinY;
    let rz = -px * sinY + pz * cosY;
    const cosX = Math.cos(angleX);
    const sinX = Math.sin(angleX);
    const ry = py * cosX - rz * sinX;
    rz = py * sinX + rz * cosX;
    return { x: rx, y: ry, z: rz };
  }
  function voxelProject(point, scale, originX, originY) {
    return {
      x: originX + point.x * scale,
      y: originY + point.y * scale - point.z * scale * 0.15
    };
  }
  function voxelCorner(x, y, z, size, depth, angleX, angleY, angleZ, scale, originX, originY) {
    const point = voxelTransform(x, y, z, size, depth, angleX, angleY, angleZ);
    const screen = voxelProject(point, scale, originX, originY);
    return { ...screen, depth: point.z };
  }
  function voxelFace(points, fill) {
    return {
      points,
      fill,
      depth: points.reduce((sum, point) => sum + point.depth, 0) / points.length
    };
  }
  function drawVoxelPolygon(points, fill) {
    voxelCtx.beginPath();
    voxelCtx.moveTo(points[0].x, points[0].y);
    points.slice(1).forEach(point => voxelCtx.lineTo(point.x, point.y));
    voxelCtx.closePath();
    voxelCtx.fillStyle = fill;
    voxelCtx.fill();
    voxelCtx.strokeStyle = canvasInkColor();
    voxelCtx.lineWidth = 1;
    voxelCtx.stroke();
  }
  // Material shade
  function voxelNeighborMap() {
    if (!voxelNeighborCache) voxelNeighborCache = new Set(voxelPixels().map(cubeKey));
    return voxelNeighborCache;
  }
  function materialFaceColor(color, faceName, cube) {
    if (voxelDepthModeSelect.value === "landscape" && faceName === "top") return shadeHex(color, 10);
    const neighborMap = voxelNeighborMap();
    const ao = [
      voxelHasNeighbor(neighborMap, cube, -1, 0),
      voxelHasNeighbor(neighborMap, cube, 1, 0),
      voxelHasNeighbor(neighborMap, cube, 0, -1),
      voxelHasNeighbor(neighborMap, cube, 0, 1)
    ].filter(Boolean).length * -5;
    const base = { back: 16, front: 26, left: -30, right: -18, top: -8, bottom: -38 }[faceName] + ao;
    return shadeHex(color, base);
  }
  function voxelPrismFaces(cube, scale, originX, originY, angleX, angleY, angleZ) {
    const size = voxelPreviewSize();
    const x = cube.x;
    const y = cube.y;
    const w = cube.w || 1;
    const h = cube.h || 1;
    const depth = cube.depth;
    const z0 = cube.z || 0;
    const z1 = z0 + depth;
    const p000 = voxelCorner(x, y, z0, size, depth, angleX, angleY, angleZ, scale, originX, originY);
    const p100 = voxelCorner(x + w, y, z0, size, depth, angleX, angleY, angleZ, scale, originX, originY);
    const p010 = voxelCorner(x, y + h, z0, size, depth, angleX, angleY, angleZ, scale, originX, originY);
    const p110 = voxelCorner(x + w, y + h, z0, size, depth, angleX, angleY, angleZ, scale, originX, originY);
    const p001 = voxelCorner(x, y, z1, size, depth, angleX, angleY, angleZ, scale, originX, originY);
    const p101 = voxelCorner(x + w, y, z1, size, depth, angleX, angleY, angleZ, scale, originX, originY);
    const p011 = voxelCorner(x, y + h, z1, size, depth, angleX, angleY, angleZ, scale, originX, originY);
    const p111 = voxelCorner(x + w, y + h, z1, size, depth, angleX, angleY, angleZ, scale, originX, originY);
    return [
      voxelFace([p000, p100, p110, p010], materialFaceColor(cube.color, "back", cube)),
      voxelFace([p001, p101, p111, p011], materialFaceColor(cube.color, "front", cube)),
      voxelFace([p000, p001, p011, p010], materialFaceColor(cube.color, "left", cube)),
      voxelFace([p100, p101, p111, p110], materialFaceColor(cube.color, "right", cube)),
      voxelFace([p000, p100, p101, p001], materialFaceColor(cube.color, "top", cube)),
      voxelFace([p010, p110, p111, p011], materialFaceColor(cube.color, "bottom", cube))
    ];
  }
  // Voxel draw
  function drawVoxelBackdrop() {
    voxelCtx.fillStyle = canvasBackgroundColor();
    voxelCtx.fillRect(0, 0, voxelCanvas.width, voxelCanvas.height);
  }
  function drawVoxelFloor(scale, originX, originY, angleX, angleY, angleZ) {
    const size = voxelPreviewSize();
    const depth = Number(voxelDepthInput.value);
    const y = size + 1;
    const a = voxelCorner(-1, y, -1, size, depth, angleX, angleY, angleZ, scale, originX, originY);
    const b = voxelCorner(size + 1, y, -1, size, depth, angleX, angleY, angleZ, scale, originX, originY);
    const c = voxelCorner(size + 1, y, depth + 1, size, depth, angleX, angleY, angleZ, scale, originX, originY);
    const d = voxelCorner(-1, y, depth + 1, size, depth, angleX, angleY, angleZ, scale, originX, originY);
    drawVoxelPolygon([a, b, c, d], "#f2f2f2");
  }
  function updateVoxelLabels() {
    voxelDepthOutput.textContent = `${voxelDepthInput.value} blocks`;
    voxelScaleOutput.textContent = `${voxelScaleInput.value} px`;
    voxelRotationXOutput.textContent = `${voxelRotationXInput.value}°`;
    voxelRotationYOutput.textContent = `${voxelRotationYInput.value}°`;
    voxelRotationZOutput.textContent = `${voxelRotationZInput.value}°`;
  }
  function drawVoxelPreview() {
    updateVoxelLabels();
    const scale = Number(voxelScaleInput.value);
    const angleX = voxelAngle(voxelRotationXInput.value);
    const angleY = voxelAngle(voxelRotationYInput.value);
    const angleZ = voxelAngle(voxelRotationZInput.value);
    const originX = voxelCanvas.width / 2;
    const originY = voxelCanvas.height / 2;
    voxelCtx.clearRect(0, 0, voxelCanvas.width, voxelCanvas.height);
    drawVoxelBackdrop();
    if (voxelFloorInput.checked) drawVoxelFloor(scale, originX, originY, angleX, angleY, angleZ);
    if (voxelPreviewStep() > 1 && !voxelSimplifiedStatusShown) { voxelSimplifiedStatusShown = true; setStatus(`Voxel preview simplified for ${state.size} by ${state.size}.`); }
    const faces = [];
    voxelPixels().forEach(cube => faces.push(...voxelPrismFaces(cube, scale, originX, originY, angleX, angleY, angleZ)));
    faces.sort((a, b) => a.depth - b.depth);
    faces.forEach(face => drawVoxelPolygon(face.points, face.fill));
  }
  function drawVoxelScanlines() {
    voxelCtx.fillStyle = "rgba(0,0,0,.05)";
    for (let y = 0; y < voxelCanvas.height; y += 4) voxelCtx.fillRect(0, y, voxelCanvas.width, 1);
  }
  function openVoxelModal() {
    voxelOverlay.hidden = false;
    voxelPixelCache = null;
    voxelNeighborCache = null;
    openVoxelBtn.setAttribute("aria-expanded", "true");
    drawVoxelPreview();
    closeVoxelBtn.focus();
  }
  function closeVoxelModal() {
    voxelOverlay.hidden = true;
    openVoxelBtn.setAttribute("aria-expanded", "false");
    openVoxelBtn.focus();
  }

  return {
    appendVoxelModeGreedyQuads, voxelModeGreedyQuads, packVoxelModeCubes, voxelModeQuadEditorPoints,
    voxelModeQuadExportPoints, voxelModeTriangleNormal, voxelModeMaterialName, buildVoxelModeOBJ,
    exportVoxelModeOBJ, alignVoxelBytes, buildVoxelModeGLB, voxelModeQuaternion, voxelModeMatrixDecompose,
    voxelModeTrsChanged, voxelModeGlbBytes, voxelModeExportBoneNames, voxelModeExportParentMap,
    voxelModeRigCubeQuads, voxelModeRigSurfaceDescriptors, voxelModeRigSurfaceQuads, voxelModeRigExportQuads,
    voxelModeRigMaterialKey, voxelModeRigMaterial, voxelModeExportArmatureNames, voxelModeExportPoint,
    voxelModeArmatureManifest, voxelModeBlenderScenePayload, buildVoxelModeBlenderScript,
    buildVoxelModeRiggedGLB, exportVoxelModeBlenderScript, voxelModeChunkBytes, buildVoxelModeVOX,
    buildVoxelModeSTL, exportVoxelModeGLB, exportVoxelModeVOX, exportVoxelModeSTL, voxelAngle,
    voxelPreviewExpansionEstimate, voxelPreviewStep, voxelPreviewSize, voxelPreviewGridBounds, cubeKey,
    voxelBrightnessDepth, voxelLandscapeDepth, voxelLayerThickness, voxelSampleColor, voxelPixels,
    mergeVoxelRects, updateVoxelLabels, drawVoxelPreview, openVoxelModal, closeVoxelModal
  };
})();
