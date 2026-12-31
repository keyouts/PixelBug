(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.PixelBugVoxelFeatures = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  const key = cube => `${Math.round(Number(cube?.x) || 0)},${Math.round(Number(cube?.y) || 0)},${Math.round(Number(cube?.z) || 0)}`;
  const bounds = cubes => {
    if (!cubes || typeof cubes[Symbol.iterator] !== "function") return null;
    const box = { minX: Infinity, minY: Infinity, minZ: Infinity, maxX: -Infinity, maxY: -Infinity, maxZ: -Infinity };
    let found = false;
    for (const cube of cubes) {
      if (!cube) continue;
      found = true;
      box.minX = Math.min(box.minX, cube.x); box.minY = Math.min(box.minY, cube.y); box.minZ = Math.min(box.minZ, cube.z);
      box.maxX = Math.max(box.maxX, cube.x); box.maxY = Math.max(box.maxY, cube.y); box.maxZ = Math.max(box.maxZ, cube.z);
    }
    return found ? box : null;
  };
  const connected = (cubes, seed) => {
    if (!Array.isArray(cubes) || !seed) return [];
    const map = new Map(cubes.map(cube => [key(cube), cube]));
    const start = map.get(key(seed));
    if (!start) return [];
    const queue = [start];
    const seen = new Set();
    const output = [];
    const offsets = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
    while (queue.length) {
      const cube = queue.shift();
      const cubeKey = key(cube);
      if (seen.has(cubeKey)) continue;
      seen.add(cubeKey);
      output.push({ ...cube });
      offsets.forEach(([dx, dy, dz]) => {
        const next = map.get(`${cube.x + dx},${cube.y + dy},${cube.z + dz}`);
        if (next && !seen.has(key(next))) queue.push(next);
      });
    }
    return output;
  };
  const facts = cubes => {
    const source = Array.isArray(cubes) ? cubes : [];
    const map = new Map(source.filter(Boolean).map(cube => [key(cube), cube]));
    const unique = Array.from(map.values());
    const box = bounds(unique);
    if (!box) return { count: 0, bounds: null, width: 0, height: 0, depth: 0, componentCount: 0, surfaceCount: 0, interiorCount: 0, center: null };
    const offsets = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
    const unseen = new Set(map.keys());
    let componentCount = 0;
    while (unseen.size) {
      componentCount += 1;
      const first = unseen.values().next().value;
      const queue = [first];
      unseen.delete(first);
      while (queue.length) {
        const currentKey = queue.shift();
        const cube = map.get(currentKey);
        if (!cube) continue;
        offsets.forEach(([dx, dy, dz]) => {
          const nextKey = `${cube.x + dx},${cube.y + dy},${cube.z + dz}`;
          if (!unseen.has(nextKey)) return;
          unseen.delete(nextKey);
          queue.push(nextKey);
        });
      }
    }
    let surfaceCount = 0;
    unique.forEach(cube => {
      if (offsets.some(([dx, dy, dz]) => !map.has(`${cube.x + dx},${cube.y + dy},${cube.z + dz}`))) surfaceCount += 1;
    });
    return {
      count: unique.length,
      bounds: box,
      width: box.maxX - box.minX + 1,
      height: box.maxY - box.minY + 1,
      depth: box.maxZ - box.minZ + 1,
      componentCount,
      surfaceCount,
      interiorCount: unique.length - surfaceCount,
      center: { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2, z: (box.minZ + box.maxZ) / 2 }
    };
  };
  const modifierPreview = (kind, sourceCubes, occupiedCubes, options = {}) => {
    const source = (Array.isArray(sourceCubes) ? sourceCubes : []).filter(Boolean);
    const occupied = new Map((Array.isArray(occupiedCubes) ? occupiedCubes : []).filter(Boolean).map(cube => [key(cube), cube]));
    const width = Math.max(1, Math.round(Number(options.width) || 1));
    const height = Math.max(1, Math.round(Number(options.height) || 1));
    const depth = Math.max(1, Math.round(Number(options.depth) || 1));
    const inBounds = cube => cube.x >= 0 && cube.y >= 0 && cube.z >= 0 && cube.x < width && cube.y < height && cube.z < depth;
    const added = []; const removed = []; const moves = [];
    let overlapCount = 0; let outOfBoundsCount = 0;
    if (!source.length) return { kind, source, added, removed, moves, overlapCount, outOfBoundsCount, summary: "Paint or select voxels to preview this modifier." };
    if (kind === "array") {
      const axis = ["x", "y", "z"].includes(options.axis) ? options.axis : "x";
      const count = Math.max(2, Math.min(Math.round(Number(options.count) || 2), 12));
      const spacing = Math.max(1, Math.round(Number(options.spacing) || 4));
      for (let copy = 1; copy < count; copy++) source.forEach(cube => {
        const next = { ...cube, [axis]: cube[axis] + spacing * copy };
        if (!inBounds(next)) { outOfBoundsCount++; return; }
        if (occupied.has(key(next))) overlapCount++;
        added.push(next);
      });
      return { kind, source, added, removed, moves, axis, count, spacing, overlapCount, outOfBoundsCount, summary: `Array preview: ${count} copies on ${axis.toUpperCase()}, ${added.length} planned placements, ${overlapCount} overlap${overlapCount === 1 ? "" : "s"}${outOfBoundsCount ? `, ${outOfBoundsCount} outside the model` : ""}.` };
    }
    if (kind === "radial") {
      const count = Math.max(2, Math.min(Math.round(Number(options.count) || 4), 16));
      const origin = { x: Number(options.origin?.x) || 0, y: Number(options.origin?.y) || 0, z: Number(options.origin?.z) || 0 };
      for (let copy = 1; copy < count; copy++) {
        const angle = copy / count * Math.PI * 2; const cos = Math.cos(angle); const sin = Math.sin(angle);
        source.forEach(cube => {
          const dx = cube.x - origin.x; const dz = cube.z - origin.z;
          const next = { ...cube, x: Math.round(origin.x + dx * cos - dz * sin), z: Math.round(origin.z + dx * sin + dz * cos) };
          if (!inBounds(next)) { outOfBoundsCount++; return; }
          if (occupied.has(key(next))) overlapCount++;
          added.push(next);
        });
      }
      return { kind, source, added, removed, moves, count, origin, overlapCount, outOfBoundsCount, summary: `Radial preview: ${count} copies around origin (${origin.x}, ${origin.y}, ${origin.z}), ${added.length} planned placements, ${overlapCount} overlap${overlapCount === 1 ? "" : "s"}${outOfBoundsCount ? `, ${outOfBoundsCount} outside the model` : ""}.` };
    }
    if (kind === "noise") {
      const amount = Math.max(1, Math.min(Number(options.amount) || 15, 100)) / 100;
      const seed = (Math.round(Number(options.noiseSeed) || 1) >>> 0) || 1;
      const unit = (cube, salt) => {
        let hash = ((Math.round(cube.x) * 73856093) ^ (Math.round(cube.y) * 19349663) ^ (Math.round(cube.z) * 83492791) ^ (seed * 2654435761) ^ (salt * 1597334677)) >>> 0;
        hash = Math.imul(hash ^ (hash >>> 16), 2246822507) >>> 0; hash = Math.imul(hash ^ (hash >>> 13), 3266489909) >>> 0;
        return ((hash ^ (hash >>> 16)) >>> 0) / 4294967295;
      };
      const offsets = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
      source.forEach(cube => {
        if (unit(cube, 0) > amount * 0.45) return;
        const offset = offsets[Math.min(offsets.length - 1, Math.floor(unit(cube, 1) * offsets.length))];
        const next = { ...cube, x: cube.x + offset[0], y: cube.y + offset[1], z: cube.z + offset[2] };
        if (!inBounds(next)) { outOfBoundsCount++; return; }
        if (occupied.has(key(next)) && key(next) !== key(cube)) overlapCount++;
        moves.push({ from: { ...cube }, to: next }); removed.push({ ...cube }); added.push(next);
      });
      return { kind, source, added, removed, moves, amount, overlapCount, outOfBoundsCount, summary: `Noise preview: ${moves.length} voxel${moves.length === 1 ? "" : "s"} will move at ${Math.round(amount * 100)}% amount${overlapCount ? `, with ${overlapCount} destination overlap${overlapCount === 1 ? "" : "s"}` : ""}.` };
    }
    const thickness = Math.max(1, Math.min(Math.round(Number(options.thickness) || 1), 8));
    const sourceKeys = new Set(source.map(key));
    source.forEach(cube => {
      const interior = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]].every(direction => {
        for (let step = 1; step <= thickness; step++) {
          const targetKey = `${cube.x + direction[0] * step},${cube.y + direction[1] * step},${cube.z + direction[2] * step}`;
          if (!occupied.has(targetKey) || (options.selectionScoped === true && !sourceKeys.has(targetKey))) return false;
        }
        return true;
      });
      if (interior) removed.push({ ...cube });
    });
    return { kind: "hollow", source, added, removed, moves, thickness, overlapCount, outOfBoundsCount, summary: removed.length ? `Hollow preview: ${removed.length} interior voxel${removed.length === 1 ? "" : "s"} will be removed, leaving a ${thickness}-voxel wall.` : `Hollow preview: no voxels are deeper than the ${thickness}-voxel wall.` };
  };

  const byColor = (cubes, color) => {
    const target = String(color || "").toLowerCase();
    if (!target) return [];
    return (Array.isArray(cubes) ? cubes : []).filter(cube => String(cube?.color || "").toLowerCase() === target).map(cube => ({ ...cube }));
  };
  const shell = (coords, thickness = 1) => {
    const source = Array.isArray(coords) ? coords : [];
    const set = new Set(source.map(key));
    const wall = Math.max(1, Math.round(Number(thickness) || 1));
    return source.filter(cube => {
      for (let radius = 1; radius <= wall; radius++) {
        if (!set.has(`${cube.x + radius},${cube.y},${cube.z}`) || !set.has(`${cube.x - radius},${cube.y},${cube.z}`) || !set.has(`${cube.x},${cube.y + radius},${cube.z}`) || !set.has(`${cube.x},${cube.y - radius},${cube.z}`) || !set.has(`${cube.x},${cube.y},${cube.z + radius}`) || !set.has(`${cube.x},${cube.y},${cube.z - radius}`)) return true;
      }
      return false;
    });
  };
  const primitive = (shape, box, options = {}) => {
    if (!box) return [];
    const output = [];
    const minX = Math.round(box.minX); const maxX = Math.round(box.maxX);
    const minY = Math.round(box.minY); const maxY = Math.round(box.maxY);
    const minZ = Math.round(box.minZ); const maxZ = Math.round(box.maxZ);
    const cx = (minX + maxX) / 2; const cy = (minY + maxY) / 2; const cz = (minZ + maxZ) / 2;
    const rx = Math.max(0.5, (maxX - minX + 1) / 2);
    const ry = Math.max(0.5, (maxY - minY + 1) / 2);
    const rz = Math.max(0.5, (maxZ - minZ + 1) / 2);
    const axis = ["x", "y", "z"].includes(options.axis) ? options.axis : "y";
    for (let z = minZ; z <= maxZ; z++) for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
      let include = shape === "box";
      if (shape === "sphere") include = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2 <= 1.0001;
      if (shape === "cylinder") {
        if (axis === "x") include = ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2 <= 1.0001;
        else if (axis === "z") include = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1.0001;
        else include = ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2 <= 1.0001;
      }
      if (include) output.push({ x, y, z });
    }
    return options.hollow === true ? shell(output, options.thickness) : output;
  };
  const mirror = (cubes, axis, origin) => {
    if (!["x", "y", "z"].includes(axis)) return [];
    const center = Number(origin?.[axis]) || 0;
    const seen = new Map();
    (Array.isArray(cubes) ? cubes : []).forEach(cube => {
      const next = { ...cube, [axis]: Math.round(center * 2 - cube[axis]) };
      seen.set(key(next), next);
    });
    return Array.from(seen.values());
  };
  const poseLerp = (left, right, amount) => {
    const t = Math.max(0, Math.min(Number(amount) || 0, 1));
    const partIds = new Set([...Object.keys(left || {}), ...Object.keys(right || {})]);
    const output = {};
    const read = (pose, field, axis) => Number(pose?.[field]?.[axis] ?? (field === "scale" ? 1 : 0));
    partIds.forEach(partId => {
      output[partId] = {};
      ["translation", "rotation", "scale"].forEach(field => {
        output[partId][field] = {};
        ["x", "y", "z"].forEach(axis => {
          const a = read(left?.[partId], field, axis);
          const b = read(right?.[partId], field, axis);
          output[partId][field][axis] = a + (b - a) * t;
        });
      });
    });
    return output;
  };
  // Timing curves
  const normalizePoseCurve = curve => {
    const bound = value => typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(100, Math.round(value))) : 0;
    return { start: bound(curve?.start), end: bound(curve?.end) };
  };
  const poseCurveProgress = (amount, curve, reverse = false) => {
    const t = Math.max(0, Math.min(Number(amount) || 0, 1));
    const { start, end } = normalizePoseCurve(curve);
    if (!start && !end) return t;
    const a = (1 - (reverse ? end : start) / 100) / 3;
    const b = 1 - (1 - (reverse ? start : end) / 100) / 3;
    const u = 1 - t;
    return 3*u*u*t*a + 3*u*t*t*b + t*t*t;
  };
  const poseTransitionProgress = (frames, from, to, amount, loopMode) => {
    if (from === to) return 0;
    const reverse = loopMode === "pingpong" && to === from - 1;
    return poseCurveProgress(amount, frames[reverse ? to : from]?.curve, reverse);
  };
  const reversePoseCurves = frames => frames.map((_, index) => {
    const previous = frames[(frames.length - 2 - index + frames.length) % frames.length];
    const { start, end } = normalizePoseCurve(previous?.curve);
    return { start:end, end:start };
  });
  // Key timing
  const retimeDurationPair = (before, current, delta) => {
    if (![before,current,delta].every(Number.isFinite) || before < 40 || before > 2000 || current < 40 || current > 2000) return null;
    const minimum = Math.max(40-before,current-2000), maximum = Math.min(2000-before,current-40);
    const shift = Math.max(minimum,Math.min(maximum,Math.round(delta)));
    return { before:before+shift,current:current-shift,shift };
  };
  const poseBreakdownPlan = (frames, index, percent, loopMode, motion, maxFrames = 240) => {
    if (!Array.isArray(frames) || frames.length < 2 || index < 0 || index >= frames.length) return {reason:"Select two adjacent pose keys."};
    if (loopMode === "pingpong") return {reason:"Switch Playback to Loop or Play Once before inserting a breakdown."};
    if (frames.length >= maxFrames) return {reason:"The timeline has reached its frame limit."};
    const next = index+1 < frames.length ? index+1 : loopMode === "loop" ? 0 : -1;
    const frame = frames[index], following = frames[next];
    if (!frame?.poses || !following?.poses) return {reason:"Select a frame with a following recorded pose."};
    if (!Number.isFinite(percent) || percent <= 0 || percent >= 100) return {reason:"Choose a percentage between 1 and 99."};
    const duration = Math.round(Number(frame.duration) || 120), first = Math.round(duration*percent/100), second = duration-first;
    if (first < 40 || second < 40) return {reason:"Increase Frame Time so both new segments have at least 40 ms."};
    if ((frame.cubes?.length || 0) > 80000) return {reason:"This frame contains too many voxels to duplicate safely."};
    const amount=first/duration, progress=motion==="curve" ? poseCurveProgress(amount,frame.curve) : amount;
    const curve=normalizePoseCurve(frame.curve);
    return {index,next,first,second,poses:poseLerp(frame.poses,following.poses,progress),leftCurve:{start:curve.start,end:0},rightCurve:{start:0,end:curve.end}};
  };
  // Trail sampling
  const poseTrailSamples = (frames, loopMode, motion, limit = 241) => {
    if (!Array.isArray(frames) || frames.length < 2 || frames.length > limit-1) return [];
    const count=motion==="step" ? 1 : Math.max(1,Math.min(4,Math.floor((limit-1)/frames.length)));
    const samples=[];
    frames.forEach((frame,index)=>{
      samples.push(frame.poses ? {poses:frame.poses,key:true,index} : null);
      const next=index+1<frames.length ? index+1 : loopMode==="loop" ? 0 : -1;
      if (!frame.poses || !frames[next]?.poses) return;
      for(let sample=1;sample<count;sample++){
        const amount=sample/count, progress=motion==="curve" ? poseTransitionProgress(frames,index,next,amount,loopMode) : amount;
        samples.push({poses:poseLerp(frame.poses,frames[next].poses,progress),key:false,index});
      }
    });
    if (loopMode==="loop" && frames[0].poses) samples.push({poses:frames[0].poses,key:true,index:0});
    return samples;
  };
  // Frame baking
  const poseCurveBakePlan = (frames, loopMode, maxFrames = 240) => {
    if (!Array.isArray(frames) || frames.length < 2) return { reason:"Add at least two pose frames." };
    if (loopMode === "pingpong") return { reason:"Switch Playback to Loop or Play Once before baking." };
    const samples = [];
    let cubeCount = 0, poseCount = 0;
    frames.forEach((frame, index) => {
      const duration = Math.max(40, Math.min(2000, Math.round(Number(frame.duration) || 120)));
      const next = index + 1 < frames.length ? index + 1 : loopMode === "loop" ? 0 : index;
      const count = next === index ? 1 : Math.max(1, Math.min(8, Math.floor(duration / 40)));
      for (let sample = 0; sample < count; sample++) {
        const begin=Math.floor(duration*sample/count), finish=Math.floor(duration*(sample+1)/count);
        samples.push({ from:index, to:next, amount:begin/duration, duration:finish-begin });
        cubeCount += frame.cubes?.length || 0;
        poseCount += Object.keys(frame.poses || {}).length + (sample ? Object.keys(frames[next].poses || {}).length : 0);
      }
    });
    if (samples.length === frames.length) return { reason:"Increase frame time to at least 80 ms to make room for in-betweens." };
    if (samples.length > maxFrames || cubeCount > 80000 || poseCount > 20000) return { reason:"This bake would create too many frames or voxel data. Shorten the animation or use shorter frame times first." };
    return { samples, cubeCount };
  };
  const bakePoseCurves = (frames, plan, copy = value => JSON.parse(JSON.stringify(value))) => (plan?.samples || []).map((sample,index) => {
    const frame=frames[sample.from], next=frames[sample.to];
    const poses=sample.amount===0 ? copy(frame.poses ?? null) : poseLerp(frame.poses,next.poses,poseCurveProgress(sample.amount,frame.curve));
    return { index,duration:sample.duration,cubes:copy(frame.cubes || []),poses };
  });
  const cameraView = input => ({
    name: String(input?.name || "View").replace(/[\u0000-\u001f<>:"/\\|?*]/g, "").trim().slice(0, 24) || "View",
    yaw: Math.max(-Math.PI * 8, Math.min(Number(input?.yaw) || 0, Math.PI * 8)),
    pitch: Math.max(-Math.PI / 2, Math.min(Number(input?.pitch) || 0, Math.PI / 2)),
    zoom: Math.max(0.35, Math.min(Number(input?.zoom) || 1, 5)),
    panX: Math.max(-4000, Math.min(Number(input?.panX) || 0, 4000)),
    panY: Math.max(-4000, Math.min(Number(input?.panY) || 0, 4000)),
    projection: input?.projection === "perspective" ? "perspective" : "orthographic"
  });

  const previewStep = (width, height, expansion = 1, budget = 48000) => {
    const safeWidth = Math.max(1, Math.round(Number(width) || 1));
    const safeHeight = Math.max(1, Math.round(Number(height) || 1));
    const safeExpansion = Math.max(1, Number(expansion) || 1);
    const safeBudget = Math.max(1, Math.round(Number(budget) || 48000));
    return Math.max(1, Math.ceil(Math.sqrt((safeWidth * safeHeight * safeExpansion) / safeBudget)));
  };
  const previewImportInfo = (width, height, expansion = 1, budget = 48000, maxCubes = 3200000) => {
    const safeWidth = Math.max(1, Math.round(Number(width) || 1));
    const safeHeight = Math.max(1, Math.round(Number(height) || 1));
    const safeExpansion = Math.max(1, Number(expansion) || 1);
    const safeMax = Math.max(1, Math.round(Number(maxCubes) || 3200000));
    const step = previewStep(safeWidth, safeHeight, safeExpansion, budget);
    const gridWidth = Math.ceil(safeWidth / step);
    const gridHeight = Math.ceil(safeHeight / step);
    return { step, gridWidth, gridHeight, fullPotential: Math.min(safeMax, safeWidth * safeHeight * safeExpansion), previewPotential: Math.min(safeMax, gridWidth * gridHeight * safeExpansion) };
  };

  const sampleColor = (pixels, startX, startY, step = 1) => {
    if (!Array.isArray(pixels) || !pixels.length) return null;
    const block = Math.max(1, Math.round(Number(step) || 1));
    const counts = new Map();
    let best = null;
    let bestCount = 0;
    for (let y = Math.max(0, Math.round(startY)); y < Math.min(pixels.length, Math.round(startY) + block); y++) {
      const row = pixels[y];
      if (!Array.isArray(row)) continue;
      for (let x = Math.max(0, Math.round(startX)); x < Math.min(row.length, Math.round(startX) + block); x++) {
        const color = row[x];
        if (!color) continue;
        const count = (counts.get(color) || 0) + 1;
        counts.set(color, count);
        if (count > bestCount) {
          best = color;
          bestCount = count;
        }
      }
    }
    return best;
  };

  return { key, bounds, connected, facts, modifierPreview, byColor, shell, primitive, mirror, poseLerp, normalizePoseCurve, poseCurveProgress, poseTransitionProgress, reversePoseCurves, retimeDurationPair, poseBreakdownPlan, poseTrailSamples, poseCurveBakePlan, bakePoseCurves, cameraView, previewStep, previewImportInfo, sampleColor };
});
