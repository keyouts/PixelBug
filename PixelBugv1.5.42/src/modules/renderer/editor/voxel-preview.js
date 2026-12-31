const {
  voxelModePreviewPoint, voxelModePreviewHitPoint, voxelModePreviewHit, voxelModePreviewStabilizedEditActive,
  resetVoxelPreviewStabilizePointer, stabilizedVoxelPreviewPoint, voxelModePreviewTarget,
  voxelModeTargetInBounds, voxelModePreviewBrushCoords, drawVoxelModePreview, updateVoxelModeTurntableLoop,
  toggleVoxelModeTurntable, drawVoxelModePoseGizmo
} = (() => {
  // Module state
  const VOXEL_MODE_FULL_PREVIEW_FACE_LIMIT = 12000;
  let voxelPreviewStabilizePointerState = null;
  let voxelModeGizmoHandles = [];
  let voxelModeRigHandles = [];
  let voxelModeRigBoneHandles = [];
  let voxelModeIkHandles = [];
  let voxelModePoseHandles = [];
  let voxelModePreviewFrame = 0;
  let voxelModeTurntableLastTime = 0;
  let voxelModePreviewFaces = [];
  let voxelModePreviewPlane = null;

  // GPU renderer
  function voxelModeParseColor(value) {
    const text = String(value || "").trim();
    const hexMatch = text.match(/^#([0-9a-f]{6})$/i);
    if (hexMatch) {
      const rgb = hexToRgb(text);
      return [rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, 1];
    }
    const rgbMatch = text.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
    if (rgbMatch) return [Number(rgbMatch[1]) / 255, Number(rgbMatch[2]) / 255, Number(rgbMatch[3]) / 255, rgbMatch[4] == null ? 1 : Number(rgbMatch[4])];
    return [0, 0, 0, 1];
  }
  function initVoxelModeWebGL() {
    if (voxelModeGlState?.gl.isContextLost()) voxelModeGlState = null;
    if (!voxelModeGlState) voxelModeGlState = window.PixelBugVoxelPreviewGpu.create(voxelModeWebGLCanvas);
    return voxelModeGlState;
  }
  function clearVoxelModeWebGL() { return window.PixelBugVoxelPreviewGpu.clear(voxelModeGlState); }
  function voxelModeClipPoint(point, transform, model) {
    const x = transform.x + point.x * transform.scale;
    const y = transform.y + point.y * transform.scale;
    const maxDepth = Math.max(1, Math.hypot(model.width, model.height, model.depth));
    return [x / voxelModeWebGLCanvas.width * 2 - 1, 1 - y / voxelModeWebGLCanvas.height * 2, Math.max(-0.98, Math.min(0.98, -point.depth / maxDepth))];
  }
  function pushVoxelModeGlVertex(target, point, color) {
    target.push(point[0], point[1], point[2], color[0], color[1], color[2], color[3]);
  }
  function drawVoxelModeGlBuffer(state, vertices, mode) { window.PixelBugVoxelPreviewGpu.draw(state, vertices, mode); }
  function voxelModeGroundFace(model, angle) {
    const y = model.height + 0.02;
    return [
      voxelModeIsoPoint(0, y, 0, model, 24, 13, 17, angle),
      voxelModeIsoPoint(model.width, y, 0, model, 24, 13, 17, angle),
      voxelModeIsoPoint(model.width, y, model.depth, model, 24, 13, 17, angle),
      voxelModeIsoPoint(0, y, model.depth, model, 24, 13, 17, angle)
    ];
  }
  function drawVoxelModeWebGLFaces(faces, transform, model, angle) {
    const state = initVoxelModeWebGL();
    if (!state) return false;
    const { gl } = state;
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    const triangles = [];
    if (model.groundPlane !== false) {
      const points = voxelModeGroundFace(model, angle).map(point => voxelModeClipPoint(point, transform, model));
      const color = isDarkTheme() ? [0.16, 0.16, 0.18, 0.42] : [0.9, 0.9, 0.92, 0.68];
      [0,1,2,0,2,3].forEach(index => pushVoxelModeGlVertex(triangles, points[index], color));
    }
    if (model.floorShadow !== false && voxelModeMap().size) {
      const center = voxelModeIsoPoint(model.width / 2, model.height + 0.01, model.depth / 2, model, 24, 13, 17, angle);
      const screen = voxelModeClipPoint(center, transform, model);
      const radiusX = Math.min(0.34, Math.max(0.05, model.width * transform.scale * 11 / voxelModeWebGLCanvas.width));
      const radiusY = Math.min(0.14, Math.max(0.025, model.depth * transform.scale * 3.5 / voxelModeWebGLCanvas.height));
      const shadow = isDarkTheme() ? [0,0,0,0.28] : [0,0,0,0.18];
      for (let i = 0; i < 28; i++) {
        const a = i / 28 * Math.PI * 2;
        const b = (i + 1) / 28 * Math.PI * 2;
        pushVoxelModeGlVertex(triangles, [screen[0], screen[1], screen[2] - 0.002], shadow);
        pushVoxelModeGlVertex(triangles, [screen[0] + Math.cos(a) * radiusX, screen[1] + Math.sin(a) * radiusY, screen[2] - 0.002], [shadow[0], shadow[1], shadow[2], 0]);
        pushVoxelModeGlVertex(triangles, [screen[0] + Math.cos(b) * radiusX, screen[1] + Math.sin(b) * radiusY, screen[2] - 0.002], [shadow[0], shadow[1], shadow[2], 0]);
      }
    }
    faces.forEach(face => {
      const points = face.points.map(point => voxelModeClipPoint(point, transform, model));
      const color = voxelModeParseColor(face.fill);
      [0,1,2,0,2,3].forEach(index => pushVoxelModeGlVertex(triangles, points[index], color));
    });
    drawVoxelModeGlBuffer(state, triangles, gl.TRIANGLES);
    if (model.outlineMode !== "none") {
      const lines = [];
      const ink = voxelModeParseColor(canvasInkColor());
      const alpha = model.outlineMode === "soft" ? 0.38 : 0.78;
      faces.forEach(face => {
        const points = face.points.map(point => voxelModeClipPoint(point, transform, model));
        for (let index = 0; index < 4; index++) {
          const next = (index + 1) % 4;
          pushVoxelModeGlVertex(lines, points[index], [ink[0], ink[1], ink[2], alpha]);
          pushVoxelModeGlVertex(lines, points[next], [ink[0], ink[1], ink[2], alpha]);
        }
      });
      gl.disable(gl.BLEND);
      drawVoxelModeGlBuffer(state, lines, gl.LINES);
      gl.enable(gl.BLEND);
    }
    return true;
  }
  function voxelModeActivePlaneGeometry(model, transform, yaw, pitch) {
    const slice = Number(model.activeSlice) || 0;
    let coords;
    let cols;
    let rows;
    if (model.activePlane === "xz") {
      const y = slice + 0.5;
      coords = [[0, y, 0], [model.width, y, 0], [model.width, y, model.depth], [0, y, model.depth]];
      cols = model.width;
      rows = model.depth;
    } else if (model.activePlane === "yz") {
      const x = slice + 0.5;
      coords = [[x, 0, 0], [x, 0, model.depth], [x, model.height, model.depth], [x, model.height, 0]];
      cols = model.depth;
      rows = model.height;
    } else {
      const z = slice + 0.5;
      coords = [[0, 0, z], [model.width, 0, z], [model.width, model.height, z], [0, model.height, z]];
      cols = model.width;
      rows = model.height;
    }
    const projected = coords.map(coord => voxelModeCameraPoint(coord[0], coord[1], coord[2], model, yaw, pitch));
    const points = voxelModeScreenPoints(projected, transform);
    return { points, projected, cols, rows, p00: points[0], p10: points[1], p01: points[3] };
  }
  function drawVoxelModeActivePlane(plane) {
    const ctx = voxelModePreviewCtx;
    ctx.save();
    ctx.beginPath();
    plane.points.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y));
    ctx.closePath();
    ctx.fillStyle = isDarkTheme() ? "rgba(255,255,255,0.045)" : "rgba(0,0,0,0.035)";
    ctx.fill();
    ctx.strokeStyle = isDarkTheme() ? "rgba(255,255,255,0.55)" : "rgba(0,0,0,0.45)";
    ctx.lineWidth = Math.max(1, Math.min(3, voxelModePreviewCanvas.width / 500));
    ctx.setLineDash([8, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
    const colStep = Math.hypot(plane.p10.x - plane.p00.x, plane.p10.y - plane.p00.y) / Math.max(1, plane.cols);
    const rowStep = Math.hypot(plane.p01.x - plane.p00.x, plane.p01.y - plane.p00.y) / Math.max(1, plane.rows);
    if (Math.min(colStep, rowStep) >= 7 && plane.cols + plane.rows <= 100) {
      ctx.strokeStyle = isDarkTheme() ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.1)";
      ctx.lineWidth = 1;
      for (let col = 1; col < plane.cols; col++) {
        const t = col / plane.cols;
        const ax = plane.points[0].x + (plane.points[1].x - plane.points[0].x) * t;
        const ay = plane.points[0].y + (plane.points[1].y - plane.points[0].y) * t;
        const bx = plane.points[3].x + (plane.points[2].x - plane.points[3].x) * t;
        const by = plane.points[3].y + (plane.points[2].y - plane.points[3].y) * t;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      }
      for (let row = 1; row < plane.rows; row++) {
        const t = row / plane.rows;
        const ax = plane.points[0].x + (plane.points[3].x - plane.points[0].x) * t;
        const ay = plane.points[0].y + (plane.points[3].y - plane.points[0].y) * t;
        const bx = plane.points[1].x + (plane.points[2].x - plane.points[1].x) * t;
        const by = plane.points[1].y + (plane.points[2].y - plane.points[1].y) * t;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      }
    }
    ctx.restore();
  }
  function voxelModePointInPolygon(point, polygon) {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const a = polygon[i];
      const b = polygon[j];
      const crosses = ((a.y > point.y) !== (b.y > point.y)) && point.x < (b.x - a.x) * (point.y - a.y) / ((b.y - a.y) || 1e-9) + a.x;
      if (crosses) inside = !inside;
    }
    return inside;
  }
  function voxelModePreviewPoint(event) {
    const rect = voxelModePreviewCanvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * voxelModePreviewCanvas.width / Math.max(1, rect.width),
      y: (event.clientY - rect.top) * voxelModePreviewCanvas.height / Math.max(1, rect.height)
    };
  }
  function voxelModePlaneCell(point, plane = voxelModePreviewPlane) {
    if (!plane || !voxelModePointInPolygon(point, plane.points)) return null;
    const ax = plane.p10.x - plane.p00.x;
    const ay = plane.p10.y - plane.p00.y;
    const bx = plane.p01.x - plane.p00.x;
    const by = plane.p01.y - plane.p00.y;
    const px = point.x - plane.p00.x;
    const py = point.y - plane.p00.y;
    const determinant = ax * by - ay * bx;
    if (Math.abs(determinant) < 1e-8) return null;
    const u = (px * by - py * bx) / determinant;
    const v = (ax * py - ay * px) / determinant;
    if (u < 0 || v < 0 || u >= 1 || v >= 1) return null;
    return { col: Math.min(plane.cols - 1, Math.floor(u * plane.cols)), row: Math.min(plane.rows - 1, Math.floor(v * plane.rows)) };
  }
  function voxelModeScreenSegmentDistance(point, start, end) {
    const vx = end.x - start.x;
    const vy = end.y - start.y;
    const length = vx * vx + vy * vy;
    if (length < 0.0001) return Math.hypot(point.x - start.x, point.y - start.y);
    const t = Math.max(0, Math.min(1, ((point.x - start.x) * vx + (point.y - start.y) * vy) / length));
    return Math.hypot(point.x - (start.x + vx * t), point.y - (start.y + vy * t));
  }
  function voxelModePreviewHitPoint(point) {
    const poseMode = voxelModePoseModeActive(), rigActionMode = voxelModeBoneDraw.active || voxelModeBoneEdit.active || voxelModeBindPaint.active || voxelModeWeightPaint.active, boneSelect = voxelModel().tool === "bone-select" && !rigActionMode, rigPointerMode = rigActionMode || poseMode || boneSelect;
    if (poseMode) {
      let nearest = null, best = 9;
      for (const handle of voxelModePoseHandles) {
        if (handle.mode === "move") {
          const distance = Math.min(voxelModeScreenSegmentDistance(point,handle.start,handle.end),Math.hypot(point.x-handle.end.x,point.y-handle.end.y));
          if (distance < best) { nearest = handle; best = distance; }
        } else {
          if (Math.hypot(point.x-handle.center.x,point.y-handle.center.y)<13) continue;
          for (let i=0;i<handle.points.length-1;i++) {
            const a=handle.points[i],b=handle.points[i+1];
            const distance=voxelModeScreenSegmentDistance(point,a,b);
            if (distance<best) {
              const theta=(i+0.5)*Math.PI*2/(handle.points.length-1);
              nearest={...handle,tangent:{x:-handle.u.x*Math.sin(theta)+handle.v.x*Math.cos(theta),y:-handle.u.y*Math.sin(theta)+handle.v.y*Math.cos(theta)}};
              best=distance;
            }
          }
        }
      }
      if (nearest) return { type:"pose-gizmo",handle:nearest,point };
    }
    if (poseMode) for (const handle of voxelModeIkHandles) {
      if (Math.hypot(point.x - handle.point.x, point.y - handle.point.y) <= handle.radius + 4) return { type: "ik-control", handle, point };
    }
    if (voxelModeBoneEdit.active || voxelModeBoneDraw.active || poseMode || boneSelect) {
      for (let index = voxelModeRigHandles.length - 1; index >= 0; index--) {
        const handle = voxelModeRigHandles[index];
        if (Math.hypot(point.x - handle.point.x, point.y - handle.point.y) <= handle.radius * 1.8) return { type: "rig-joint", handle, point };
      }
    }
    if (voxelModeBoneEdit.active || poseMode || boneSelect) {
      for (let index = voxelModeRigBoneHandles.length - 1; index >= 0; index--) {
        const handle = voxelModeRigBoneHandles[index];
        if (voxelModeScreenSegmentDistance(point, handle.start, handle.end) <= handle.radius) return { type: "rig-bone", handle, point };
      }
    }
    if (!rigPointerMode) for (let index = voxelModeGizmoHandles.length - 1; index >= 0; index--) {
      const handle = voxelModeGizmoHandles[index];
      if (Math.hypot(point.x - handle.end.x, point.y - handle.end.y) <= handle.radius * 1.6) return { type: "gizmo", handle, point };
    }
    for (let index = voxelModePreviewFaces.length - 1; index >= 0; index--) {
      const face = voxelModePreviewFaces[index];
      if (voxelModePointInPolygon(point, face.screenPoints)) return { type: "face", face, point };
    }
    const cell = voxelModePlaneCell(point);
    if (cell) return { type: "plane", cell, point };
    return { type: "background", point };
  }
  function voxelModePreviewHit(event) {
    return voxelModePreviewHitPoint(voxelModePreviewPoint(event));
  }
  function voxelModePreviewStabilizedEditActive(eraseOverride = false) {
    return stabilizeEnabled && (eraseOverride || ["paint", "erase"].includes(voxelModel().tool));
  }
  function resetVoxelPreviewStabilizePointer(event) {
    if (!event) {
      voxelPreviewStabilizePointerState = null;
      return null;
    }
    const point = voxelModePreviewPoint(event);
    voxelPreviewStabilizePointerState = { samples: [point], point: { ...point } };
    return point;
  }
  function stabilizedVoxelPreviewPoint(event, final = false) {
    if (!voxelPreviewStabilizePointerState) return resetVoxelPreviewStabilizePointer(event);
    const raw = voxelModePreviewPoint(event);
    voxelPreviewStabilizePointerState.samples.push(raw);
    if (voxelPreviewStabilizePointerState.samples.length > 3) voxelPreviewStabilizePointerState.samples.shift();
    let weight = 1;
    let total = 0;
    let x = 0;
    let y = 0;
    voxelPreviewStabilizePointerState.samples.forEach(sample => {
      x += sample.x * weight;
      y += sample.y * weight;
      total += weight;
      weight *= 2;
    });
    const averaged = final ? raw : { x: x / total, y: y / total };
    const current = voxelPreviewStabilizePointerState.point;
    if (!final && Math.hypot(averaged.x - current.x, averaged.y - current.y) < 4) return current;
    voxelPreviewStabilizePointerState.point = averaged;
    return averaged;
  }
  function voxelModePreviewTarget(hit, erase = false) {
    if (!hit || ["background", "gizmo", "rig-joint", "rig-bone"].includes(hit.type)) return null;
    if (hit.type === "plane") return voxelModeCoordFromCell(hit.cell.col, hit.cell.row);
    const cube = hit.face?.cube;
    if (!cube) return null;
    if (erase) return { x: cube.x, y: cube.y, z: cube.z };
    const normal = hit.face.editNormal || voxelModeFaceNormal(hit.face.faceName);
    return { x: cube.x + normal.x, y: cube.y + normal.y, z: cube.z + normal.z };
  }
  function voxelModeTargetInBounds(target, model = voxelModel()) {
    return Boolean(target && target.x >= 0 && target.y >= 0 && target.z >= 0 && target.x < model.width && target.y < model.height && target.z < model.depth);
  }
  function voxelModePreviewBrushCoords(target) {
    const model = voxelModel();
    const size = Math.max(1, Math.min(Math.round(Number(model.brushSize) || 1), 6));
    const start = -Math.floor((size - 1) / 2);
    const coords = [];
    for (let z = start; z < start + size; z++) for (let y = start; y < start + size; y++) for (let x = start; x < start + size; x++) coords.push({ x: target.x + x, y: target.y + y, z: target.z + z });
    return coords;
  }
  function drawVoxelModeHover(transform, model, angle) {
    if (voxelModeBoneDraw.active || voxelModeBoneEdit.active || voxelModeBindPaint.active || voxelModeWeightPaint.active || voxelModePoseModeActive()) return;
    if (!voxelModePreviewHover || ["background", "gizmo", "rig-joint", "rig-bone"].includes(voxelModePreviewHover.type)) return;
    const tool = voxelModel().tool;
    const erase = tool === "erase" || voxelModePreviewHover.erase === true;
    const faceTool = ["pick", "surface", "replace"].includes(tool);
    const hitCube = voxelModePreviewHover.face?.cube;
    const target = faceTool && hitCube ? { x: hitCube.x, y: hitCube.y, z: hitCube.z } : voxelModePreviewTarget(voxelModePreviewHover, erase);
    if (!voxelModeTargetInBounds(target)) return;
    if (erase || faceTool) {
      const face = voxelModePreviewHover.face;
      if (!face) return;
      voxelModePreviewCtx.save();
      voxelModePreviewCtx.beginPath();
      face.screenPoints.forEach((point, index) => index ? voxelModePreviewCtx.lineTo(point.x, point.y) : voxelModePreviewCtx.moveTo(point.x, point.y));
      voxelModePreviewCtx.closePath();
      const fill = erase ? "rgba(255,70,70,0.28)" : tool === "replace" ? "rgba(255,190,60,0.3)" : tool === "surface" ? "rgba(80,210,150,0.28)" : "rgba(255,255,255,0.22)";
      voxelModePreviewCtx.fillStyle = fill;
      voxelModePreviewCtx.fill();
      voxelModePreviewCtx.strokeStyle = erase ? "#ff4646" : canvasInkColor();
      voxelModePreviewCtx.lineWidth = Math.max(2, transform.scale * 1.8);
      voxelModePreviewCtx.stroke();
      voxelModePreviewCtx.restore();
      return;
    }
    if (!["paint", "extrude"].includes(tool) || voxelModeGetCube(target.x, target.y, target.z)) return;
    const cubes = [];
    if (tool === "extrude" && voxelModePreviewHover.face) {
      const normal = voxelModePreviewHover.face.editNormal || voxelModeFaceNormal(voxelModePreviewHover.face.faceName);
      const source = voxelModePreviewHover.face.cube;
      for (let step = 1; step <= voxelModeBrushDepth(model); step++) cubes.push({ x: source.x + normal.x * step, y: source.y + normal.y * step, z: source.z + normal.z * step, color, material: model.activeMaterial, w: 1, h: 1, d: 1 });
    } else cubes.push({ ...target, color, material: model.activeMaterial, w: 1, h: 1, d: 1 });
    const { yaw, pitch } = voxelModeCameraAngles(model);
    voxelModePreviewCtx.save();
    voxelModePreviewCtx.globalAlpha = 0.48;
    cubes.filter(cube => voxelModeTargetInBounds(cube)).forEach(cube => {
      const faces = ["bottom", "back", "right", "front", "left", "top"].map(faceName => voxelModeCubeFace(cube, faceName, model, angle)).filter(face => voxelModeNormalDepth(face.normal, yaw, pitch) > 1e-5).sort((a, b) => a.depth - b.depth);
      faces.forEach(face => drawVoxelModePoly(voxelModePreviewCtx, face.points, face.fill, transform, { stroke: canvasInkColor(), lineWidth: Math.max(1, transform.scale) }));
    });
    voxelModePreviewCtx.restore();
  }
  function voxelModeDraftCubeVisible(cube, map) {
    if (!cube || !voxelModePartVisible(cube.partId)) return false;
    return !map.has(voxelModeKey(cube.x + 1, cube.y, cube.z)) || !map.has(voxelModeKey(cube.x - 1, cube.y, cube.z)) || !map.has(voxelModeKey(cube.x, cube.y + 1, cube.z)) || !map.has(voxelModeKey(cube.x, cube.y - 1, cube.z)) || !map.has(voxelModeKey(cube.x, cube.y, cube.z + 1)) || !map.has(voxelModeKey(cube.x, cube.y, cube.z - 1));
  }
  function voxelModeSurfaceCubesForDraft(model, angle = voxelModeYawAngle(model)) {
    const map = voxelModeMap();
    let source;
    if (map.size > VOXEL_MODE_DRAFT_CUBE_LIMIT) {
      if (!voxelModeDraftSampleCache) {
        voxelModeDraftSampleCache = new Map();
        const stride = Math.max(1, Math.ceil(map.size / VOXEL_MODE_DRAFT_DOT_LIMIT));
        let index = 0;
        map.forEach((cube, key) => {
          if (index++ % stride === 0 && voxelModePartVisible(cube.partId)) voxelModeDraftSampleCache.set(key, cube);
        });
      }
      if (voxelModeDraftDirtyKeys.size) {
        voxelModeDraftDirtyKeys.forEach(key => {
          const cube = map.get(key);
          if (cube && voxelModePartVisible(cube.partId)) voxelModeDraftSampleCache.set(key, cube);
          else voxelModeDraftSampleCache.delete(key);
        });
        while (voxelModeDraftSampleCache.size > VOXEL_MODE_DRAFT_DOT_LIMIT) voxelModeDraftSampleCache.delete(voxelModeDraftSampleCache.keys().next().value);
        voxelModeDraftDirtyKeys.clear();
      }
      source = voxelModeDraftSampleCache;
    } else {
      if (!voxelModeDraftSurfaceCache) {
        voxelModeDraftSurfaceCache = new Map();
        map.forEach((cube, key) => { if (voxelModeDraftCubeVisible(cube, map)) voxelModeDraftSurfaceCache.set(key, cube); });
        voxelModeDraftDirtyKeys.clear();
      } else if (voxelModeDraftDirtyKeys.size) {
        voxelModeDraftDirtyKeys.forEach(key => {
          const cube = map.get(key);
          if (voxelModeDraftCubeVisible(cube, map)) voxelModeDraftSurfaceCache.set(key, cube);
          else voxelModeDraftSurfaceCache.delete(key);
        });
        voxelModeDraftDirtyKeys.clear();
      }
      source = voxelModeDraftSurfaceCache;
    }
    const stride = Math.max(1, Math.ceil(source.size / (voxelModePoseFastPreview ? 4500 : VOXEL_MODE_DRAFT_DOT_LIMIT)));
    const items = [];
    let index = 0;
    source.forEach(cube => {
      if (index++ % stride) return;
      const center = voxelModeCubeCenter(cube);
      const posed = voxelModeCubeTransformPoint(cube, center, model.rigPreview !== false);
      const point = voxelModeIsoPoint(posed.x, posed.y, posed.z, model, 24, 13, 17, angle);
      items.push({ point, color: cube.color, cube });
    });
    items.sort((a, b) => a.point.depth - b.point.depth);
    return items;
  }
  function drawVoxelModeDraftPreview(model, angle, cubeCount, reason = "large model") {
    const bounds = voxelModePreviewCornerBounds(model, angle, voxelModeCameraAngles(model).pitch);
    const transform = voxelModePreviewTransform(bounds, model);
    const dots = voxelModeSurfaceCubesForDraft(model, angle);
    const size = Math.max(1.5, Math.min(8, transform.scale * 7));
    const hitSize = Math.max(7, size * 1.7), keepRigHits = voxelModeBoneDraw.active || voxelModeBindPaint.active || voxelModeWeightPaint.active, activeWeightBone = model.bindingView === true ? voxelModeSelectedBone() : null;
    voxelModePreviewFaces = [];
    dots.forEach(item => {
      const x = transform.x + item.point.x * transform.scale;
      const y = transform.y + item.point.y * transform.scale;
      voxelModePreviewCtx.fillStyle = activeWeightBone ? VoxelWeighting.heatColor(VoxelWeighting.selectedWeight(voxelModeCubeInfluences(item.cube, voxelModeCubeCenter(item.cube)), activeWeightBone.id)) : model.bindingView === true ? voxelModeBindingColor(item.cube.boneId) : item.color;
      voxelModePreviewCtx.fillRect(Math.round(x - size / 2), Math.round(y - size / 2), Math.ceil(size), Math.ceil(size));
      if (keepRigHits) voxelModePreviewFaces.push({ cube: item.cube, faceName: "top", editNormal: { x: 0, y: 0, z: 1 }, depth: item.point.depth, screenPoints: [{ x: x - hitSize, y: y - hitSize }, { x: x + hitSize, y: y - hitSize }, { x: x + hitSize, y: y + hitSize }, { x: x - hitSize, y: y + hitSize }] });
    });
    voxelModePreviewCtx.fillStyle = canvasMutedColor();
    voxelModePreviewCtx.font = `800 ${Math.max(12, voxelModePreviewCanvas.width / 55)}px system-ui, sans-serif`;
    const viewText = model.turntable ? "Turntable" : voxelModeViewName(model.cameraPreset);
    voxelModePreviewCtx.fillText(`${model.width}×${model.height}×${model.depth} • ${cubeCount} cubes • draft preview • ${viewText}`, 16, voxelModePreviewCanvas.height - 34);
    voxelModePreviewCtx.fillText(`Large ${reason}: orbit and slice-plane painting remain available.`, 16, voxelModePreviewCanvas.height - 14);
    return transform;
  }
  function drawVoxelModeCanvasGround(model, transform, angle) {
    if (model.groundPlane === false && model.floorShadow === false) return;
    const points = voxelModeGroundFace(model, angle);
    if (model.groundPlane !== false) {
      drawVoxelModePoly(voxelModePreviewCtx, points, isDarkTheme() ? "rgba(48,48,54,0.42)" : "rgba(226,226,232,0.72)", transform, { stroke: model.outlineMode === "none" ? false : isDarkTheme() ? "rgba(255,255,255,0.16)" : "rgba(0,0,0,0.12)", lineWidth: 1 });
    }
    if (model.floorShadow !== false && voxelModeMap().size) {
      const center = voxelModeIsoPoint(model.width / 2, model.height + 0.01, model.depth / 2, model, 24, 13, 17, angle);
      const point = voxelModeScreenPoints([center], transform)[0];
      voxelModePreviewCtx.save();
      const rx = Math.max(12, Math.min(voxelModePreviewCanvas.width * 0.28, model.width * transform.scale * 10));
      const ry = Math.max(6, Math.min(voxelModePreviewCanvas.height * 0.09, model.depth * transform.scale * 3));
      const gradient = voxelModePreviewCtx.createRadialGradient(point.x, point.y, 0, point.x, point.y, rx);
      gradient.addColorStop(0, isDarkTheme() ? "rgba(0,0,0,0.32)" : "rgba(0,0,0,0.2)");
      gradient.addColorStop(1, "rgba(0,0,0,0)");
      voxelModePreviewCtx.translate(point.x, point.y);
      voxelModePreviewCtx.scale(1, ry / rx);
      voxelModePreviewCtx.fillStyle = gradient;
      voxelModePreviewCtx.beginPath();
      voxelModePreviewCtx.arc(0, 0, rx, 0, Math.PI * 2);
      voxelModePreviewCtx.fill();
      voxelModePreviewCtx.restore();
    }
  }
  function drawVoxelModeReferenceView(canvasEl, mode) {
    if (!canvasEl) return;
    const context = canvasEl.getContext("2d", { alpha: false });
    const model = voxelModel();
    context.fillStyle = canvasBackgroundColor();
    context.fillRect(0, 0, canvasEl.width, canvasEl.height);
    const map = voxelModeMap();
    if (!map.size) return;
    if (mode === "iso") {
      const view = { ...model, projection: "orthographic", cameraYaw: Math.PI / 4, cameraPitch: -Math.PI / 6, cameraZoom: 1, cameraPanX: 0, cameraPanY: 0, turntable: false };
      const bounds = voxelModePreviewCornerBounds(view, view.cameraYaw, view.cameraPitch);
      const pad = 12;
      const scale = Math.min((canvasEl.width - pad * 2) / Math.max(1, bounds.maxX - bounds.minX), (canvasEl.height - pad * 2) / Math.max(1, bounds.maxY - bounds.minY));
      const transform = { scale, x: (canvasEl.width - (bounds.maxX - bounds.minX) * scale) / 2 - bounds.minX * scale, y: (canvasEl.height - (bounds.maxY - bounds.minY) * scale) / 2 - bounds.minY * scale };
      const pointCache = new WeakMap();
      voxelModeSurfaceFaceDescriptors().map(item => voxelModeCubeFace(item.cube, item.faceName, view, view.cameraYaw, pointCache, view.cameraPitch)).filter(Boolean).sort((a, b) => a.depth - b.depth).forEach(face => drawVoxelModePoly(context, face.points, face.fill, transform, { stroke: false }));
      return;
    }
    const definitions = {
      front: { cols: model.width, rows: model.height, u: "x", v: "y", depth: "z" },
      right: { cols: model.depth, rows: model.height, u: "z", v: "y", depth: "x" },
      top: { cols: model.width, rows: model.depth, u: "x", v: "z", depth: "y" }
    };
    const view = definitions[mode] || definitions.front;
    const cell = Math.max(1, Math.floor(Math.min((canvasEl.width - 16) / view.cols, (canvasEl.height - 16) / view.rows)));
    const ox = Math.floor((canvasEl.width - view.cols * cell) / 2);
    const oy = Math.floor((canvasEl.height - view.rows * cell) / 2);
    const visible = new Map();
    map.forEach(cube => {
      const key = `${cube[view.u]},${cube[view.v]}`;
      const current = visible.get(key);
      if (!current || cube[view.depth] >= current[view.depth]) visible.set(key, cube);
    });
    visible.forEach(cube => {
      context.fillStyle = cube.color;
      context.fillRect(ox + cube[view.u] * cell, oy + cube[view.v] * cell, cell, cell);
    });
  }
  function drawVoxelModeDraftReference(canvasEl, label) {
    if (!canvasEl) return;
    const context = canvasEl.getContext("2d", { alpha: false });
    context.fillStyle = canvasBackgroundColor();
    context.fillRect(0, 0, canvasEl.width, canvasEl.height);
    context.fillStyle = canvasMutedColor();
    context.font = `800 ${Math.max(11, canvasEl.width / 24)}px system-ui, sans-serif`;
    context.textAlign = "center";
    context.fillText(`${label} draft`, canvasEl.width / 2, canvasEl.height / 2);
  }
  function drawVoxelModeMultiView() {
    if (voxelModel().fourView !== true) return;
    if (voxelModeMap().size > VOXEL_MODE_DRAFT_CUBE_LIMIT) {
      drawVoxelModeDraftReference(voxelModeFrontViewCanvas, "Front");
      drawVoxelModeDraftReference(voxelModeRightViewCanvas, "Right");
      drawVoxelModeDraftReference(voxelModeTopViewCanvas, "Top");
      drawVoxelModeDraftReference(voxelModeIsoViewCanvas, "Iso");
      return;
    }
    drawVoxelModeReferenceView(voxelModeFrontViewCanvas, "front");
    drawVoxelModeReferenceView(voxelModeRightViewCanvas, "right");
    drawVoxelModeReferenceView(voxelModeTopViewCanvas, "top");
    drawVoxelModeReferenceView(voxelModeIsoViewCanvas, "iso");
  }
  function drawVoxelModeSelectionGizmo(transform, model, angle) {
    voxelModeGizmoHandles = [];
    const box = voxelModeSelectionBox;
    if (!box) return;
    const center = { x: (box.minX + box.maxX + 1) / 2, y: (box.minY + box.maxY + 1) / 2, z: (box.minZ + box.maxZ + 1) / 2 };
    const length = Math.max(2, Math.min(6, Math.max(box.maxX - box.minX + 1, box.maxY - box.minY + 1, box.maxZ - box.minZ + 1) * 0.55));
    const origin = voxelModeScreenPoints([voxelModeIsoPoint(center.x, center.y, center.z, model, 24, 13, 17, angle)], transform)[0];
    const axes = [
      { axis: "x", point: { x: center.x + length, y: center.y, z: center.z }, color: "#ef5350" },
      { axis: "y", point: { x: center.x, y: center.y + length, z: center.z }, color: "#66bb6a" },
      { axis: "z", point: { x: center.x, y: center.y, z: center.z + length }, color: "#42a5f5" }
    ];
    voxelModePreviewCtx.save();
    axes.forEach(item => {
      const end = voxelModeScreenPoints([voxelModeIsoPoint(item.point.x, item.point.y, item.point.z, model, 24, 13, 17, angle)], transform)[0];
      const radius = Math.max(6, Math.min(11, transform.scale * 5));
      voxelModePreviewCtx.strokeStyle = item.color;
      voxelModePreviewCtx.fillStyle = item.color;
      voxelModePreviewCtx.lineWidth = Math.max(3, transform.scale * 1.5);
      voxelModePreviewCtx.beginPath();
      voxelModePreviewCtx.moveTo(origin.x, origin.y);
      voxelModePreviewCtx.lineTo(end.x, end.y);
      voxelModePreviewCtx.stroke();
      voxelModePreviewCtx.fillRect(end.x - radius, end.y - radius, radius * 2, radius * 2);
      voxelModePreviewCtx.fillStyle = "#ffffff";
      voxelModePreviewCtx.font = `900 ${Math.max(10, radius * 1.25)}px system-ui, sans-serif`;
      voxelModePreviewCtx.textAlign = "center";
      voxelModePreviewCtx.textBaseline = "middle";
      voxelModePreviewCtx.fillText(item.axis.toUpperCase(), end.x, end.y);
      voxelModeGizmoHandles.push({ ...item, origin, end, radius, worldLength: length, vector: { x: end.x - origin.x, y: end.y - origin.y } });
    });
    voxelModePreviewCtx.restore();
  }
  function drawVoxelModeAxes(transform, model, angle) {
    if (model.showAxes === false) return;
    const origin = normalizeVoxelOrigin(model.origin, model.width, model.height, model.depth);
    const length = Math.max(2, Math.min(6, Math.max(model.width, model.height, model.depth) / 5));
    const start = voxelModeScreenPoints([voxelModeIsoPoint(origin.x, origin.y, origin.z, model, 24, 13, 17, angle)], transform)[0];
    const axes = [
      { label: "X", color: "#ef5350", point: { x: origin.x + length, y: origin.y, z: origin.z } },
      { label: "Y", color: "#66bb6a", point: { x: origin.x, y: origin.y + length, z: origin.z } },
      { label: "Z", color: "#42a5f5", point: { x: origin.x, y: origin.y, z: origin.z + length } }
    ];
    voxelModePreviewCtx.save();
    voxelModePreviewCtx.lineWidth = Math.max(2, transform.scale);
    voxelModePreviewCtx.textAlign = "center";
    voxelModePreviewCtx.textBaseline = "middle";
    voxelModePreviewCtx.font = `900 ${Math.max(10, Math.min(15, transform.scale * 5))}px system-ui, sans-serif`;
    axes.forEach(axis => {
      const end = voxelModeScreenPoints([voxelModeIsoPoint(axis.point.x, axis.point.y, axis.point.z, model, 24, 13, 17, angle)], transform)[0];
      voxelModePreviewCtx.strokeStyle = axis.color;
      voxelModePreviewCtx.fillStyle = axis.color;
      voxelModePreviewCtx.beginPath();
      voxelModePreviewCtx.moveTo(start.x, start.y);
      voxelModePreviewCtx.lineTo(end.x, end.y);
      voxelModePreviewCtx.stroke();
      voxelModePreviewCtx.beginPath();
      voxelModePreviewCtx.arc(end.x, end.y, Math.max(5, transform.scale * 2.2), 0, Math.PI * 2);
      voxelModePreviewCtx.fill();
      voxelModePreviewCtx.fillStyle = "#ffffff";
      voxelModePreviewCtx.fillText(axis.label, end.x, end.y);
    });
    voxelModePreviewCtx.restore();
  }
  // Pose handles
  function drawVoxelModePoseGizmo(transform,model,angle,bone) {
    voxelModePoseHandles = [];
    if (!voxelModePoseModeActive() || document.getElementById("voxel-pose-gizmo")?.checked === false) return;
    const action=document.getElementById("voxel-pose-drag-action")?.value || "grab";
    const selected=voxelModePoseGizmoSelection(bone,action);
    if (!selected) return;
    const ctx=voxelModePreviewCtx;
    const axes=["x","y","z"], colors={x:"#e86b79",y:"#68c58c",z:"#69a8f5"};
    const project=world=>voxelModeScreenPoints([voxelModeIsoPoint(world.x,world.y,world.z,model,24,13,17,angle)],transform)[0];
    const center=project(selected.world);
    const vectors=axes.map((axis,index)=>{
      if(selected.mode==="move") return {x:axis==="x"?1:0,y:axis==="y"?1:0,z:axis==="z"?1:0};
      const i=index*4,m=selected.matrix;
      const length=Math.hypot(m[i],m[i+1],m[i+2])||1;
      return {x:m[i]/length,y:m[i+1]/length,z:m[i+2]/length};
    });
    const basis=vectors.map(vector=>{
      const point=project({x:selected.world.x+vector.x,y:selected.world.y+vector.y,z:selected.world.z+vector.z});
      return {x:point.x-center.x,y:point.y-center.y};
    });
    const longest=Math.max(...basis.map(p=>Math.hypot(p.x,p.y)),0.01);
    const factor=46/longest;
    const label=(point,axis)=>{
      ctx.fillStyle=colors[axis];ctx.strokeStyle="#17212a";ctx.lineWidth=2;
      ctx.beginPath();ctx.rect(point.x-9,point.y-9,18,18);ctx.fill();ctx.stroke();
      ctx.fillStyle="#17212a";ctx.font="900 12px system-ui, sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";
      ctx.fillText(axis.toUpperCase(),point.x,point.y);
    };
    const stroke=(points,axis)=>{
      ctx.beginPath();points.forEach((point,i)=>i?ctx.lineTo(point.x,point.y):ctx.moveTo(point.x,point.y));
      ctx.strokeStyle="#17212a";ctx.lineWidth=5;ctx.stroke();
      ctx.strokeStyle=colors[axis];ctx.lineWidth=2.8;ctx.stroke();
    };
    ctx.save();
    ctx.lineJoin="round";ctx.lineCap="round";
    axes.forEach((axis,index)=>{
      if(selected.mode==="move") {
        const vector=basis[index],length=Math.hypot(vector.x,vector.y);
        if(length<longest*0.16) return;
        const unit={x:vector.x/length,y:vector.y/length};
        const start={x:center.x+unit.x*13,y:center.y+unit.y*13};
        const end={x:center.x+unit.x*46,y:center.y+unit.y*46};
        stroke([start,end],axis);
        ctx.fillStyle=colors[axis];ctx.strokeStyle="#17212a";ctx.lineWidth=2;
        ctx.beginPath();ctx.moveTo(end.x,end.y);ctx.lineTo(end.x-unit.x*13-unit.y*6,end.y-unit.y*13+unit.x*6);ctx.lineTo(end.x-unit.x*13+unit.y*6,end.y-unit.y*13-unit.x*6);ctx.closePath();ctx.fill();ctx.stroke();
        const badge={x:end.x+unit.x*11,y:end.y+unit.y*11};
        label(badge,axis);
        voxelModePoseHandles.push({...selected,axis,start,end:badge});
      } else {
        const a=basis[(index+1)%3],b=basis[(index+2)%3];
        const u={x:a.x*factor,y:a.y*factor},v={x:b.x*factor,y:b.y*factor};
        const points=Array.from({length:49},(_,i)=>{
          const theta=i*Math.PI*2/48;
          return {x:center.x+u.x*Math.cos(theta)+v.x*Math.sin(theta),y:center.y+u.y*Math.cos(theta)+v.y*Math.sin(theta)};
        });
        stroke(points,axis);
        const badge=points.reduce((best,p)=>index===0?p.y<best.y?p:best:index===1?p.x>best.x?p:best:p.y>best.y?p:best,points[0]);
        label(badge,axis);
        voxelModePoseHandles.push({...selected,axis,center,u,v,points});
      }
    });
    ctx.restore();
  }
  function drawVoxelModeRigOverlay(transform, model, angle) {
    voxelModeRigHandles = [];
    voxelModeRigBoneHandles = [];
    voxelModeIkHandles = [];
    voxelModePoseHandles = [];
    if (model.rigVisible === false || !voxelModeParts().length) return;
    const armature = voxelModeArmature();
    const activeBone = voxelModeSelectedBone();
    const activeJoint = voxelModeSelectedJoint();
    const editRest = voxelModeBoneEdit.active || voxelModeBoneDraw.active;
    const bones = armature.bones;
    const bindingHighlightVisible = Boolean(activeBone && bones.length > 1 && model.bindingView !== true);
    const pointByJoint = new Map();
    const worldByJoint = new Map();
    voxelModePreviewCtx.save();
    voxelModePreviewFaces.filter(face => bindingHighlightVisible ? face.cube.boneId === activeBone.id : false).forEach(face => {
      voxelModePreviewCtx.beginPath();
      face.screenPoints.forEach((point, index) => index ? voxelModePreviewCtx.lineTo(point.x, point.y) : voxelModePreviewCtx.moveTo(point.x, point.y));
      voxelModePreviewCtx.closePath();
      voxelModePreviewCtx.strokeStyle = "rgba(255, 196, 48, 0.9)";
      voxelModePreviewCtx.lineWidth = Math.max(1.5, transform.scale * 1.2);
      voxelModePreviewCtx.stroke();
    });
    armature.joints.forEach(joint => {
      const directPart = voxelModeJointPart(joint.id);
      const linkedBone = bones.find(bone => bone.tailJointId === joint.id) || bones.find(bone => bone.headJointId === joint.id);
      const ownerPart = directPart || voxelModePartById(linkedBone?.partId) || voxelModeParts()[0];
      if (ownerPart?.visible === false) return;
      const world = editRest ? { ...joint.position } : linkedBone ? voxelModeBoneTransformPoint(joint.position, linkedBone.id, model.rigPreview !== false) : voxelModePartTransformPoint(joint.position, ownerPart?.id, model.rigPreview !== false);
      const point = voxelModeScreenPoints([voxelModeIsoPoint(world.x, world.y, world.z, model, 24, 13, 17, angle)], transform)[0];
      worldByJoint.set(joint.id, world);
      pointByJoint.set(joint.id, point);
    });
    bones.forEach(bone => {
      const start = pointByJoint.get(bone.headJointId);
      const end = pointByJoint.get(bone.tailJointId);
      if (!start || !end) return;
      const selected = bone.id === activeBone?.id;
      if (selected) { voxelModePreviewCtx.strokeStyle = "rgba(255, 196, 48, 0.18)"; voxelModePreviewCtx.lineWidth = Math.min(90, Math.max(9, (Number(bone.bindRadius) || 1.5) * Math.max(3, transform.scale * 4))); voxelModePreviewCtx.beginPath(); voxelModePreviewCtx.moveTo(start.x, start.y); voxelModePreviewCtx.lineTo(end.x, end.y); voxelModePreviewCtx.stroke(); }
      voxelModePreviewCtx.strokeStyle = selected ? "rgba(255, 196, 48, 0.98)" : "rgba(92, 180, 255, 0.82)";
      voxelModePreviewCtx.lineWidth = selected ? 4.5 : 2.6;
      voxelModePreviewCtx.beginPath();
      voxelModePreviewCtx.moveTo(start.x, start.y);
      voxelModePreviewCtx.lineTo(end.x, end.y);
      voxelModePreviewCtx.stroke();
      voxelModeRigBoneHandles.push({ boneId: bone.id, start, end, radius: selected ? 8 : 6 });
    });
    armature.joints.forEach(joint => {
      const point = pointByJoint.get(joint.id);
      if (!point) return;
      const directPart = voxelModeJointPart(joint.id);
      const attached = voxelModeJointBones(joint.id);
      const selected = joint.id === activeJoint?.id;
      const activeAttached = attached.some(bone => bone.id === activeBone?.id);
      const radius = selected ? 8 : activeAttached ? 6.5 : 5;
      voxelModeRigHandles.push({ jointId: joint.id, partId: directPart?.id || "", boneIds: attached.map(bone => bone.id), point, world: worldByJoint.get(joint.id) || { ...joint.position }, radius });
      voxelModePreviewCtx.fillStyle = selected ? "#ffffff" : activeAttached ? "#ffc430" : "#5cb4ff";
      voxelModePreviewCtx.strokeStyle = selected ? "#111111" : canvasBackgroundColor();
      voxelModePreviewCtx.lineWidth = selected ? 3 : 2;
      voxelModePreviewCtx.beginPath();
      voxelModePreviewCtx.arc(point.x, point.y, radius, 0, Math.PI * 2);
      voxelModePreviewCtx.fill();
      voxelModePreviewCtx.stroke();
      if (selected) {
        voxelModePreviewCtx.beginPath();
        voxelModePreviewCtx.moveTo(point.x - radius - 5, point.y);
        voxelModePreviewCtx.lineTo(point.x + radius + 5, point.y);
        voxelModePreviewCtx.moveTo(point.x, point.y - radius - 5);
        voxelModePreviewCtx.lineTo(point.x, point.y + radius + 5);
        voxelModePreviewCtx.stroke();
      }
    });
    if (voxelModePoseModeActive() && !editRest) {
      for (const chain of (armature.ikChains || []).filter(item => item.enabled !== false)) for (const kind of ["target", "pole"]) {
        const world = chain[kind];
        const point = voxelModeScreenPoints([voxelModeIsoPoint(world.x, world.y, world.z, model, 24, 13, 17, angle)], transform)[0];
        const radius = 8;
        voxelModeIkHandles.push({ endBoneId: chain.endBoneId, kind, world: { ...world }, point, radius });
        const ctx = voxelModePreviewCtx;
        ctx.fillStyle = kind === "target" ? "#73e5b1" : "#e2a0ff";
        ctx.strokeStyle = "#17212a";
        ctx.lineWidth = 2;
        ctx.beginPath();
        if (kind === "target") ctx.rect(point.x-radius, point.y-radius, radius*2, radius*2);
        else { ctx.moveTo(point.x,point.y-radius); ctx.lineTo(point.x+radius,point.y); ctx.lineTo(point.x,point.y+radius); ctx.lineTo(point.x-radius,point.y); ctx.closePath(); }
        ctx.fill(); ctx.stroke();
        ctx.font = "800 11px system-ui, sans-serif";
        ctx.fillText(kind === "target" ? "IK" : "Pole", point.x+radius+3, point.y-5);
      }
    }
    if (activeBone) {
      const labelPoint = pointByJoint.get(activeBone.tailJointId) || pointByJoint.get(activeBone.headJointId);
      if (labelPoint) {
        voxelModePreviewCtx.fillStyle = canvasInkColor();
        voxelModePreviewCtx.font = "800 11px system-ui, sans-serif";
        voxelModePreviewCtx.fillText(activeBone.name, labelPoint.x + 11, labelPoint.y - 11);
      }
    }
    if (!editRest) drawVoxelModePoseGizmo(transform,model,angle,activeBone);
    const current = voxelModePartById(voxelModeBoneDraw.currentPartId);
    const hover = voxelModeBoneDraw.hoverPoint;
    const drawStart = current?.pivot || voxelModeBoneDraw.startPoint;
    const startScreen = drawStart ? voxelModeScreenPoints([voxelModeIsoPoint(drawStart.x, drawStart.y, drawStart.z, model, 24, 13, 17, angle)], transform)[0] : null;
    if (voxelModeBoneDraw.active && startScreen) {
      voxelModePreviewCtx.strokeStyle = "#111111";
      voxelModePreviewCtx.fillStyle = "#ffc430";
      voxelModePreviewCtx.lineWidth = 3;
      voxelModePreviewCtx.beginPath();
      voxelModePreviewCtx.arc(startScreen.x, startScreen.y, 8, 0, Math.PI * 2);
      voxelModePreviewCtx.fill();
      voxelModePreviewCtx.stroke();
    }
    if (voxelModeBoneDraw.active && hover) {
      const end = voxelModeScreenPoints([voxelModeIsoPoint(hover.x, hover.y, hover.z, model, 24, 13, 17, angle)], transform)[0];
      if (startScreen) {
        voxelModePreviewCtx.strokeStyle = "rgba(255, 196, 48, 0.98)";
        voxelModePreviewCtx.lineWidth = 3;
        voxelModePreviewCtx.setLineDash([7, 5]);
        voxelModePreviewCtx.beginPath();
        voxelModePreviewCtx.moveTo(startScreen.x, startScreen.y);
        voxelModePreviewCtx.lineTo(end.x, end.y);
        voxelModePreviewCtx.stroke();
        voxelModePreviewCtx.setLineDash([]);
      }
      voxelModePreviewCtx.strokeStyle = "#111111";
      voxelModePreviewCtx.fillStyle = "#ffc430";
      voxelModePreviewCtx.lineWidth = 3;
      voxelModePreviewCtx.beginPath();
      voxelModePreviewCtx.arc(end.x, end.y, 10, 0, Math.PI * 2);
      voxelModePreviewCtx.fill();
      voxelModePreviewCtx.stroke();
      voxelModePreviewCtx.beginPath();
      voxelModePreviewCtx.moveTo(end.x - 16, end.y);
      voxelModePreviewCtx.lineTo(end.x + 16, end.y);
      voxelModePreviewCtx.moveTo(end.x, end.y - 16);
      voxelModePreviewCtx.lineTo(end.x, end.y + 16);
      voxelModePreviewCtx.stroke();
      voxelModePreviewCtx.fillStyle = "#111111";
      voxelModePreviewCtx.beginPath();
      voxelModePreviewCtx.arc(end.x, end.y, 3, 0, Math.PI * 2);
      voxelModePreviewCtx.fill();
    }
    voxelModePreviewCtx.restore();
  }
  function drawVoxelModePreview(options = {}) {
    if (!voxelModePreviewCtx || !voxelModePreviewCanvas) return;
    const model = voxelModel();
    const { yaw, pitch } = voxelModeCameraAngles(model);
    const angle = yaw;
    const trail = transform => {
      if (!options.exporting && options.hideMotionTrail !== true && options.hideGuides !== true && typeof drawVoxelModeMotionTrail === "function") drawVoxelModeMotionTrail(transform,model,angle);
    };
    const cubeCount = voxelModeMap().size;
    const forceDraft = cubeCount > VOXEL_MODE_DRAFT_CUBE_LIMIT || (voxelModePoseFastPreview && cubeCount > VOXEL_MODE_HEAVY_CUBE_LIMIT && options.exporting !== true);
    const useWebGL = !forceDraft && model.renderer === "webgl" && Boolean(initVoxelModeWebGL());
    voxelModePreviewCtx.clearRect(0, 0, voxelModePreviewCanvas.width, voxelModePreviewCanvas.height);
    if (voxelModeWebGLCanvas) voxelModeWebGLCanvas.style.visibility = useWebGL ? "visible" : "hidden";
    if (!useWebGL) {
      clearVoxelModeWebGL();
      if (options.transparent !== true) {
        voxelModePreviewCtx.fillStyle = canvasBackgroundColor();
        voxelModePreviewCtx.fillRect(0, 0, voxelModePreviewCanvas.width, voxelModePreviewCanvas.height);
      }
    }
    const bounds = voxelModePreviewCornerBounds(model, yaw, pitch);
    const transform = voxelModePreviewTransform(bounds, model);
    voxelModePreviewPlane = voxelModeActivePlaneGeometry(model, transform, yaw, pitch);
    if (!useWebGL) {
      drawVoxelModeCanvasGround(model, transform, angle);
      if (options.hideGuides !== true) { drawVoxelModeActivePlane(voxelModePreviewPlane); drawVoxelModeAxes(transform, model, angle); }
    }
    if (!cubeCount) {
      voxelModePreviewFaces = [];
      voxelModeGizmoHandles = [];
      if (useWebGL) clearVoxelModeWebGL();
      if (useWebGL && options.transparent !== true) {
        voxelModePreviewCtx.fillStyle = canvasBackgroundColor();
        voxelModePreviewCtx.fillRect(0, 0, voxelModePreviewCanvas.width, voxelModePreviewCanvas.height);
        if (options.hideGuides !== true) drawVoxelModeActivePlane(voxelModePreviewPlane);
      }
      if (!options.animationPreview && !options.exporting && !voxelModePoseFastPreview) drawVoxelModeAnimationOnionPreview(transform, model, angle, yaw, pitch);
      if (options.hideStatus !== true) {
        voxelModePreviewCtx.fillStyle = canvasMutedColor();
        voxelModePreviewCtx.font = `800 ${Math.max(14, voxelModePreviewCanvas.width / 45)}px system-ui, sans-serif`;
        voxelModePreviewCtx.fillText("Click the active slice plane to place the first voxel.", 28, 42);
        voxelModePreviewCtx.fillText("Drag outside the plane to orbit. Use the wheel to zoom.", 28, 70);
      }
      if (options.hideGuides !== true) {
        drawVoxelModeHover(transform, model, angle);
        drawVoxelModeRigOverlay(transform, model, angle);
        trail(transform);
      } else { voxelModeRigHandles = []; voxelModeRigBoneHandles = []; voxelModeIkHandles = []; voxelModePoseHandles = []; }
      if (!options.exporting && !voxelModePoseFastPreview) drawVoxelModeMultiView();
      return;
    }
    if (forceDraft || (!useWebGL && cubeCount > VOXEL_MODE_HEAVY_CUBE_LIMIT)) {
      const draftTransform = drawVoxelModeDraftPreview(model, angle, cubeCount);
      if (options.hideGuides !== true) { drawVoxelModeRigOverlay(draftTransform, model, angle); trail(draftTransform); }
      else { voxelModeRigHandles = []; voxelModeRigBoneHandles = []; voxelModeIkHandles = []; voxelModePoseHandles = []; }
      if (!options.exporting && !voxelModePoseFastPreview) drawVoxelModeMultiView();
      return;
    }
    const descriptors = voxelModeSurfaceFaceDescriptors();
    if (!useWebGL && descriptors.length > VOXEL_MODE_FULL_PREVIEW_FACE_LIMIT) {
      const draftTransform = drawVoxelModeDraftPreview(model, angle, cubeCount);
      if (options.hideGuides !== true) { drawVoxelModeRigOverlay(draftTransform, model, angle); trail(draftTransform); }
      else { voxelModeRigHandles = []; voxelModeRigBoneHandles = []; voxelModeIkHandles = []; voxelModePoseHandles = []; }
      if (!options.exporting && !voxelModePoseFastPreview) drawVoxelModeMultiView();
      return;
    }
    const pointCache = new WeakMap();
    const faces = descriptors.map(item => voxelModeCubeFace(item.cube, item.faceName, model, angle, pointCache, pitch)).filter(Boolean).sort((a, b) => a.depth - b.depth);
    if (useWebGL) {
      drawVoxelModeWebGLFaces(faces, transform, model, angle);
      voxelModePreviewFaces = faces.map(face => ({ ...face, screenPoints: voxelModeScreenPoints(face.points, transform) }));
      if (options.hideGuides !== true) { drawVoxelModeActivePlane(voxelModePreviewPlane); drawVoxelModeAxes(transform, model, angle); }
    } else {
      const outline = model.outlineMode === "none" ? false : model.outlineMode === "soft" ? (isDarkTheme() ? "rgba(255,255,255,0.3)" : "rgba(0,0,0,0.26)") : canvasInkColor();
      voxelModePreviewFaces = faces.map(face => {
        const screenPoints = drawVoxelModePoly(voxelModePreviewCtx, face.points, face.fill, transform, { stroke: outline, lineWidth: model.outlineMode === "soft" ? Math.max(0.5, transform.scale * 0.55) : Math.max(0.75, transform.scale) });
        return { ...face, screenPoints };
      });
    }
    if (!options.animationPreview && !options.exporting) drawVoxelModeModifierPreview(transform, model, angle, yaw, pitch);
    if (!options.animationPreview && !options.exporting && !voxelModePoseFastPreview) drawVoxelModeAnimationOnionPreview(transform, model, angle, yaw, pitch);
    if (options.hideGuides !== true) {
      drawVoxelModeHover(transform, model, angle);
      drawVoxelModeSelectionGizmo(transform, model, angle);
      drawVoxelModeRigOverlay(transform, model, angle);
      trail(transform);
    } else { voxelModeGizmoHandles = []; voxelModePoseHandles = []; voxelModeIkHandles = []; voxelModeRigHandles = []; voxelModeRigBoneHandles = []; }
    if (options.hideStatus !== true) {
      voxelModePreviewCtx.fillStyle = canvasMutedColor();
      voxelModePreviewCtx.font = `800 ${Math.max(12, voxelModePreviewCanvas.width / 55)}px system-ui, sans-serif`;
      const viewText = model.turntable ? "Turntable" : voxelModeViewName(model.cameraPreset);
      const rendererText = useWebGL ? "GPU" : "Canvas";
      voxelModePreviewCtx.fillText(`${model.width}×${model.height}×${model.depth} • ${cubeCount} cubes • ${faces.length} camera-facing surfaces • ${rendererText} • ${viewText}`, 16, voxelModePreviewCanvas.height - 16);
    }
    if (!options.exporting && !voxelModePoseFastPreview) drawVoxelModeMultiView();
  }
  function runVoxelModeTurntable(timestamp = 0) {
    const model = voxelModel();
    if (!voxelModeScreen || model.turntable !== true) {
      voxelModePreviewFrame = 0;
      voxelModeTurntableLastTime = 0;
      return;
    }
    const delta = voxelModeTurntableLastTime ? Math.min(80, timestamp - voxelModeTurntableLastTime) : 16;
    voxelModeTurntableLastTime = timestamp;
    voxelModeTurntableAngle = (voxelModeTurntableAngle + delta * 0.00042) % (Math.PI * 2);
    drawVoxelModePreview();
    voxelModePreviewFrame = requestAnimationFrame(runVoxelModeTurntable);
  }
  function updateVoxelModeTurntableLoop() {
    cancelAnimationFrame(voxelModePreviewFrame);
    voxelModePreviewFrame = 0;
    voxelModeTurntableLastTime = 0;
    if (voxelModeScreen && voxelModel().turntable === true) voxelModePreviewFrame = requestAnimationFrame(runVoxelModeTurntable);
  }
  function toggleVoxelModeTurntable() {
    const model = voxelModel();
    voxelModeAnimationPlaying = false;
    updateVoxelModeAnimationLoop();
    model.turntable = !model.turntable;
    voxelModePreviewHover = null;
    if (model.turntable) voxelModeTurntableAngle = Number(model.cameraYaw) || 0;
    else {
      model.cameraYaw = voxelModeTurntableAngle;
      model.cameraPreset = -1;
    }
    updateVoxelModeViewControls();
    updateVoxelModeTurntableLoop();
    renderVoxelMode();
    saveLocal();
    setStatus(model.turntable ? "Voxel turntable preview on." : "Voxel turntable stopped at the current camera angle.");
  }

  return {
    voxelModePreviewPoint, voxelModePreviewHitPoint, voxelModePreviewHit, voxelModePreviewStabilizedEditActive,
    resetVoxelPreviewStabilizePointer, stabilizedVoxelPreviewPoint, voxelModePreviewTarget,
    voxelModeTargetInBounds, voxelModePreviewBrushCoords, drawVoxelModePreview, updateVoxelModeTurntableLoop,
    toggleVoxelModeTurntable, drawVoxelModePoseGizmo
  };
})();
