(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.PixelBugVoxelInverseKinematics = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  // Vector operations
  const epsilon = 1e-8;
  const axes = [{ x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 1 }];
  const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
  const subtract = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
  const scale = (v, n) => ({ x: v.x * n, y: v.y * n, z: v.z * n });
  const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
  const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
  const length = v => Math.hypot(v.x, v.y, v.z);
  const unit = (v, fallback = axes[1]) => length(v) > epsilon ? scale(v, 1 / length(v)) : fallback;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const finite = v => v && [v.x, v.y, v.z].every(Number.isFinite);
  const perpendicular = v => {
    const axis = axes.reduce((best, next) => Math.abs(dot(v, next)) < Math.abs(dot(v, best)) ? next : best);
    return unit(subtract(axis, scale(v, dot(axis, v))));
  };

  // Limb geometry
  function limbTarget(first, second, target, elbow, tip, flip = false, poleTarget = null) {
    if (![first, second].every(n => Number.isFinite(n) && n > epsilon) || ![target, elbow, tip].every(finite)) return null;
    const distance = length(target);
    const direction = unit(target, unit(tip, unit(elbow)));
    const reach = clamp(distance, Math.abs(first - second), first + second);
    const reference = finite(poleTarget) ? poleTarget : elbow;
    const projected = subtract(reference, scale(direction, dot(reference, direction)));
    const bend = scale(unit(projected, perpendicular(direction)), flip ? -1 : 1);
    const along = reach > epsilon ? clamp((first * first - second * second + reach * reach) / (2 * reach), -first, first) : 0;
    const height = Math.sqrt(Math.max(0, first * first - along * along));
    return { elbow: add(scale(direction, along), scale(bend, height)), tip: scale(direction, reach), bend };
  }

  // Rotation conversion
  function alignment(from, to) {
    const a = unit(from), b = unit(to), cosine = clamp(dot(a, b), -1, 1);
    const axisCross = cross(a, b), sine = length(axisCross);
    if (sine < epsilon && cosine > 0) return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const { x, y, z } = unit(axisCross, perpendicular(a));
    const s = sine < epsilon ? 0 : sine, t = 1 - cosine;
    return [
      cosine + x*x*t, y*x*t + z*s, z*x*t - y*s, 0,
      x*y*t - z*s, cosine + y*y*t, z*y*t + x*s, 0,
      x*z*t + y*s, y*z*t - x*s, cosine + z*z*t, 0,
      0, 0, 0, 1
    ];
  }
  function euler(matrix) {
    const y = Math.asin(clamp(-matrix[2], -1, 1));
    const regular = Math.abs(Math.cos(y)) > 1e-7;
    const x = regular ? Math.atan2(matrix[6], matrix[10]) : Math.atan2(-matrix[9], matrix[5]);
    const z = regular ? Math.atan2(matrix[1], matrix[0]) : 0;
    return { x: x * 180 / Math.PI, y: y * 180 / Math.PI, z: z * 180 / Math.PI };
  }

  // Joint limits
  function clampRotation(value, limits) {
    const result = { ...value };
    for (const axis of ["x", "y", "z"]) {
      const range = limits?.[axis];
      if (range) result[axis] = clamp(value[axis], range.min, range.max);
    }
    return result;
  }

  function boundedPose(upper, lower, upperLimits, lowerLimits, evaluate) {
    let angles = [clampRotation(upper, upperLimits), clampRotation(lower, lowerLimits)];
    let best = evaluate(angles);
    for (const step of [30, 15, 7.5, 3, 1, 0.25, 0.05]) {
      for (let round = 0; round < 3; round++) {
        let changed = false;
        for (let joint = 0; joint < 2; joint++) for (const axis of ["x", "y", "z"]) {
          const range = (joint ? lowerLimits : upperLimits)?.[axis];
          const previous = angles[joint][axis];
          for (const direction of [-1, 1]) {
            const value = clamp(previous + step * direction, range?.min ?? -180, range?.max ?? 180);
            if (value === previous) continue;
            const candidate = angles.map(item => ({ ...item }));
            candidate[joint][axis] = value;
            const score = evaluate(candidate);
            if (score < best - 1e-12) { best = score; angles = candidate; changed = true; }
          }
        }
        if (!changed) break;
      }
    }
    return angles;
  }

  // Pose solution
  function solve({ upperBase, lowerRest, upperRotation, lowerRotation, first, second, target, flip, poleTarget, upperLimits, lowerLimits }, math) {
    if (!finite(target)) return null;
    const { point, multiply, inverse, rotation } = math;
    const firstEnd = { x: 0, y: first, z: 0 }, secondEnd = { x: 0, y: second, z: 0 };
    const upper = rotation(upperRotation), lower = rotation(lowerRotation);
    const currentElbow = point(upper, firstEnd);
    const currentTip = point(multiply(upper, multiply(lowerRest, lower)), secondEnd);
    const desired = limbTarget(first, second, point(inverse(upperBase), target), currentElbow, currentTip, flip, finite(poleTarget) ? point(inverse(upperBase), poleTarget) : null);
    if (!desired) return null;
    let upperAngles = euler(multiply(alignment(currentElbow, desired.elbow), upper));
    const lowerBase = multiply(rotation(upperAngles), lowerRest);
    const lowerDirection = point(inverse(lowerBase), desired.tip);
    let lowerAngles = euler(multiply(alignment(point(lower, secondEnd), lowerDirection), lower));
    const limited = Boolean(upperLimits || lowerLimits);
    const endpoint = (a, b) => point(multiply(rotation(a), multiply(lowerRest, rotation(b))), secondEnd);
    if (limited && [upperAngles, lowerAngles].some((angles,index) => ["x","y","z"].some(axis => { const range = (index ? lowerLimits : upperLimits)?.[axis]; return range && (angles[axis] < range.min || angles[axis] > range.max); }))) {
      const targetLocal = point(inverse(upperBase), target);
      const evaluate = ([a,b]) => {
        const error = length(subtract(endpoint(a,b), targetLocal));
        const bend = length(subtract(point(rotation(a), firstEnd), desired.elbow));
        return error*error + 0.0001*bend*bend;
      };
      [upperAngles, lowerAngles] = boundedPose(upperAngles, lowerAngles, upperLimits, lowerLimits, evaluate);
    }
    if (limited) { upperAngles = clampRotation(upperAngles, upperLimits); lowerAngles = clampRotation(lowerAngles, lowerLimits); }
    const reached = point(upperBase, endpoint(upperAngles, lowerAngles));
    const error = length(subtract(reached, target));
    if (![upperAngles, lowerAngles, reached].every(finite) || !Number.isFinite(error)) return null;
    const pole = point(upperBase, add(desired.elbow, scale(desired.bend, first + second)));
    return finite(pole) ? { upperRotation: upperAngles, lowerRotation: lowerAngles, reached, error, pole, limited } : null;
  }
  return { limbTarget, solve, euler, clampRotation };
});
