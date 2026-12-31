"use strict";

(function attach(root, factory) {
  const api = Object.freeze({ create: factory });
  if (root) root.PixelBugVoxelRigExport = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createVoxelRigExport(dependencies = {}) {
  const { VoxelFeatures, voxelModeMatrixRotation, voxelModeCleanPartName, voxelModeParts, voxelModeArmatureBones, voxelModeMap, voxelModeBoneByPartId, voxelModeKey, voxelModel, VoxelWeighting, isHexColor, hexToRgb, voxelModeMaterialName, voxelModeArmature, voxelModeSortedCubes, VOXEL_MODE_MATERIALS, voxelModeCubeInfluences, voxelModeBoneById, bytesToBase64, voxelModeArmatureParts, voxelModePartById, voxelModeArmatureJoints, voxelModeMatrixIdentity, voxelModeBoneRestMatrix, voxelModeBoneMatrices, voxelModeMatrixMultiply, voxelModeMatrixInverse, voxelModeBonePoseMatrix, voxelModeQuadEditorPoints, voxelModeTriangleNormal, alignVoxelBytes, voxelModeMatrixTranslation, voxelModeMatrixScale, voxelModeAnimationFrames, voxelModeGlbBytes } = dependencies;

function voxelModeQuaternion(rotation = {}) {
  return voxelModeMatrixDecompose(voxelModeMatrixRotation(rotation)).rotation;
}

function voxelModeMatrixDecompose(matrix) {
  const translation = [matrix[12], matrix[13], matrix[14]];
  let scaleX = Math.hypot(matrix[0], matrix[1], matrix[2]) || 1;
  const scaleY = Math.hypot(matrix[4], matrix[5], matrix[6]) || 1;
  const scaleZ = Math.hypot(matrix[8], matrix[9], matrix[10]) || 1;
  const determinant = matrix[0] * (matrix[5] * matrix[10] - matrix[9] * matrix[6]) - matrix[4] * (matrix[1] * matrix[10] - matrix[9] * matrix[2]) + matrix[8] * (matrix[1] * matrix[6] - matrix[5] * matrix[2]);
  if (determinant < 0) scaleX = -scaleX;
  const m00 = matrix[0] / scaleX, m01 = matrix[4] / scaleY, m02 = matrix[8] / scaleZ;
  const m10 = matrix[1] / scaleX, m11 = matrix[5] / scaleY, m12 = matrix[9] / scaleZ;
  const m20 = matrix[2] / scaleX, m21 = matrix[6] / scaleY, m22 = matrix[10] / scaleZ;
  let x = 0, y = 0, z = 0, w = 1;
  const trace = m00 + m11 + m22;
  if (trace > 0) {
    const factor = Math.sqrt(trace + 1) * 2;
    w = factor / 4;
    x = (m21 - m12) / factor;
    y = (m02 - m20) / factor;
    z = (m10 - m01) / factor;
  } else if (m00 > m11 && m00 > m22) {
    const factor = Math.sqrt(1 + m00 - m11 - m22) * 2;
    w = (m21 - m12) / factor;
    x = factor / 4;
    y = (m01 + m10) / factor;
    z = (m02 + m20) / factor;
  } else if (m11 > m22) {
    const factor = Math.sqrt(1 + m11 - m00 - m22) * 2;
    w = (m02 - m20) / factor;
    x = (m01 + m10) / factor;
    y = factor / 4;
    z = (m12 + m21) / factor;
  } else {
    const factor = Math.sqrt(1 + m22 - m00 - m11) * 2;
    w = (m10 - m01) / factor;
    x = (m02 + m20) / factor;
    y = (m12 + m21) / factor;
    z = factor / 4;
  }
  const length = Math.hypot(x, y, z, w) || 1;
  return { translation, rotation: [x / length, y / length, z / length, w / length], scale: [scaleX, scaleY, scaleZ] };
}

function voxelModeTrsChanged(first, second, tolerance = 0.0001) {
  return first.some((value, index) => Math.abs(value - second[index]) > tolerance);
}

function voxelModeExportBoneNames(parts) {
  const used = new Set();
  const names = new Map();
  parts.forEach((part, index) => {
    const base = voxelModeCleanPartName(part.name, index ? `Bone ${index + 1}` : "Root").slice(0, 56) || (index ? `Bone ${index + 1}` : "Root");
    let name = base;
    let suffix = 2;
    while (used.has(name.toLowerCase())) name = `${base.slice(0, 51)} ${suffix++}`;
    used.add(name.toLowerCase());
    names.set(part.id, name);
  });
  return names;
}

function voxelModeExportParentMap(parts) {
  const ids = new Set(parts.map(part => part.id));
  const parents = new Map(parts.map(part => [part.id, ids.has(part.parentId) && part.parentId !== part.id ? part.parentId : ""]));
  parts.forEach(part => {
    const seen = new Set([part.id]);
    let current = parents.get(part.id);
    while (current) {
      if (seen.has(current)) {
        parents.set(part.id, "");
        break;
      }
      seen.add(current);
      current = parents.get(current);
    }
  });
  return parents;
}

function voxelModeRigCubeQuads() {
  const fallbackPartId = voxelModeParts()[0].id;
  const partIds = new Set(voxelModeParts().map(part => part.id));
  const bones = voxelModeArmatureBones();
  const boneIds = new Set(bones.map(bone => bone.id));
  const fallbackBoneId = bones[0]?.id || "";
  const quads = [];
  voxelModeMap().forEach(cube => {
    const partId = partIds.has(cube.partId) ? cube.partId : fallbackPartId;
    const boneId = boneIds.has(cube.boneId) ? cube.boneId : voxelModeBoneByPartId(partId)?.id || fallbackBoneId;
    const common = { width: 1, height: 1, color: cube.color, material: cube.material || "matte", partId, boneId, ...(cube.weights?.length ? { weights: cube.weights } : {}) };
    quads.push(
      { ...common, faceName: "top", plane: cube.y + 1, u: cube.x, v: cube.z },
      { ...common, faceName: "bottom", plane: cube.y, u: cube.x, v: cube.z },
      { ...common, faceName: "front", plane: cube.z + 1, u: cube.x, v: cube.y },
      { ...common, faceName: "back", plane: cube.z, u: cube.x, v: cube.y },
      { ...common, faceName: "right", plane: cube.x + 1, u: cube.z, v: cube.y },
      { ...common, faceName: "left", plane: cube.x, u: cube.z, v: cube.y }
    );
  });
  return quads;
}

function voxelModeRigSurfaceDescriptors() {
  const fallbackPartId = voxelModeParts()[0].id;
  const partIds = new Set(voxelModeParts().map(part => part.id));
  const bones = voxelModeArmatureBones();
  const boneIds = new Set(bones.map(bone => bone.id));
  const fallbackBoneId = bones[0]?.id || "";
  const map = voxelModeMap();
  const faces = [];
  map.forEach(cube => {
    const partId = partIds.has(cube.partId) ? cube.partId : fallbackPartId;
    const boneId = boneIds.has(cube.boneId) ? cube.boneId : voxelModeBoneByPartId(partId)?.id || fallbackBoneId;
    const visible = (dx, dy, dz) => {
      const neighbor = map.get(voxelModeKey(cube.x + dx, cube.y + dy, cube.z + dz));
      if (!neighbor) return true;
      if (voxelModel().deformationMode === "smooth") return false;
      const neighborPartId = partIds.has(neighbor.partId) ? neighbor.partId : fallbackPartId;
      const neighborBoneId = boneIds.has(neighbor.boneId) ? neighbor.boneId : voxelModeBoneByPartId(neighborPartId)?.id || fallbackBoneId;
      return neighborBoneId !== boneId;
    };
    const boundCube = { ...cube, partId, boneId };
    if (visible(0, -1, 0)) faces.push({ cube: boundCube, faceName: "bottom" });
    if (visible(0, 0, -1)) faces.push({ cube: boundCube, faceName: "back" });
    if (visible(1, 0, 0)) faces.push({ cube: boundCube, faceName: "right" });
    if (visible(0, 0, 1)) faces.push({ cube: boundCube, faceName: "front" });
    if (visible(-1, 0, 0)) faces.push({ cube: boundCube, faceName: "left" });
    if (visible(0, 1, 0)) faces.push({ cube: boundCube, faceName: "top" });
  });
  return faces;
}

function voxelModeRigSurfaceQuads() {
  const groups = new Map();
  const mapping = {
    top: cube => ({ plane: cube.y + 1, u: cube.x, v: cube.z }),
    bottom: cube => ({ plane: cube.y, u: cube.x, v: cube.z }),
    front: cube => ({ plane: cube.z + 1, u: cube.x, v: cube.y }),
    back: cube => ({ plane: cube.z, u: cube.x, v: cube.y }),
    right: cube => ({ plane: cube.x + 1, u: cube.z, v: cube.y }),
    left: cube => ({ plane: cube.x, u: cube.z, v: cube.y })
  };
  voxelModeRigSurfaceDescriptors().forEach(({ cube, faceName }) => {
    const cell = mapping[faceName](cube);
    const material = cube.material || "matte";
    const weightKey = JSON.stringify(VoxelWeighting?.manual(cube.weights) || []);
    const key = `${faceName}|${cell.plane}|${cube.color}|${material}|${cube.boneId}|${weightKey}`;
    if (!groups.has(key)) groups.set(key, { faceName, plane: cell.plane, color: cube.color, material, partId: cube.partId, boneId: cube.boneId, weights: cube.weights, cells: new Set() });
    groups.get(key).cells.add(`${cell.u},${cell.v}`);
  });
  const quads = [];
  groups.forEach(group => {
    const cells = new Set(group.cells);
    while (cells.size) {
      const ordered = Array.from(cells, key => key.split(",").map(Number)).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
      const [u, v] = ordered[0];
      let width = 1;
      while (cells.has(`${u + width},${v}`)) width++;
      let height = 1;
      let complete = true;
      while (complete) {
        for (let offset = 0; offset < width; offset++) {
          if (!cells.has(`${u + offset},${v + height}`)) {
            complete = false;
            break;
          }
        }
        if (complete) height++;
      }
      for (let row = 0; row < height; row++) for (let column = 0; column < width; column++) cells.delete(`${u + column},${v + row}`);
      quads.push({ faceName: group.faceName, plane: group.plane, u, v, width, height, color: group.color, material: group.material, partId: group.partId, boneId: group.boneId, ...(group.weights?.length ? { weights: group.weights } : {}) });
    }
  });
  return quads;
}

function voxelModeRigExportQuads(mode = "cubes") {
  return mode === "surface" ? voxelModeRigSurfaceQuads() : voxelModeRigCubeQuads();
}

function voxelModeRigMaterialKey(quad) {
  return `${quad.material || "matte"}|${String(quad.color || "#ffffff").toLowerCase()}`;
}

function voxelModeRigMaterial(quad) {
  const material = quad.material || "matte";
  const colorValue = isHexColor(quad.color) ? quad.color.toLowerCase() : "#ffffff";
  const [red, green, blue] = hexToRgb(colorValue).map(value => value / 255);
  const alpha = material === "glass" ? 0.46 : 1;
  const entry = {
    name: voxelModeMaterialName(colorValue, material),
    pbrMetallicRoughness: {
      baseColorFactor: [red, green, blue, alpha],
      metallicFactor: material === "metal" ? 0.85 : 0,
      roughnessFactor: material === "metal" ? 0.24 : material === "glass" ? 0.12 : 0.82
    },
    doubleSided: material === "glass",
    extras: { pixelBugColor: colorValue, pixelBugMaterial: material }
  };
  if (material === "glass") entry.alphaMode = "BLEND";
  if (material === "glow") entry.emissiveFactor = [red, green, blue];
  if (material === "unlit") entry.extensions = { KHR_materials_unlit: {} };
  return entry;
}

function voxelModeExportArmatureNames(bones) {
  const used = new Set();
  const names = new Map();
  bones.forEach((bone, index) => {
    const base = voxelModeCleanPartName(bone.name, `Bone ${index + 1}`).slice(0, 56) || `Bone ${index + 1}`;
    let name = base;
    let suffix = 2;
    while (used.has(name.toLowerCase())) name = `${base.slice(0, 51)} ${suffix++}`;
    used.add(name.toLowerCase());
    names.set(bone.id, name);
  });
  return names;
}

function voxelModeExportPoint(point, model = voxelModel()) {
  const voxel = [Number(point.x), Number(point.y), Number(point.z)];
  const gltf = [voxel[0], model.height - voxel[1], voxel[2]];
  const blender = [gltf[0], -gltf[2], gltf[1]];
  return { voxel, gltf, blender };
}

function voxelModeArmatureManifest(geometryMode, exportNames) {
  const model = voxelModel();
  const armature = voxelModeArmature();
  const joints = armature.joints.map(joint => ({ id: joint.id, ...voxelModeExportPoint(joint.position, model) }));
  const jointById = new Map(joints.map(joint => [joint.id, joint]));
  const bones = armature.bones.map(bone => {
    const head = jointById.get(bone.headJointId);
    const tail = jointById.get(bone.tailJointId);
    let boundVoxelCount = 0;
    voxelModeMap().forEach(cube => { if (cube.boneId === bone.id) boundVoxelCount++; });
    return {
      id: bone.id,
      name: exportNames.get(bone.id) || bone.name,
      sourceName: bone.name,
      partId: bone.partId,
      parentBoneId: bone.parentBoneId || "",
      headJointId: bone.headJointId,
      tailJointId: bone.tailJointId,
      head: head?.voxel || [0, 0, 0],
      tail: tail?.voxel || [0, 1, 0],
      headGltf: head?.gltf || [0, 0, 0],
      tailGltf: tail?.gltf || [0, 1, 0],
      headBlender: head?.blender || [0, 0, 0],
      tailBlender: tail?.blender || [0, 0, 1],
      rollDegrees: Number(bone.roll) || 0,
      deform: bone.deform !== false,
      connected: bone.connected === true,
      bindRadius: Number(bone.bindRadius) || 1.5,
      boundVoxelCount
    };
  });
  return {
    format: "pixelbug-armature",
    version: 3,
    sourceId: model.sourceId,
    name: armature.name || "Voxel Armature",
    geometry: geometryMode,
    dimensions: [model.width, model.height, model.depth],
    origin: [model.origin.x, model.origin.y, model.origin.z],
    coordinateSystem: { voxel: "X_RIGHT_Y_DOWN_Z_FORWARD", gltf: "Y_UP", blender: "Z_UP", unitScale: 1 },
    binding: { mode: model.deformationMode === "rigid" ? "RIGID" : "SMOOTH", influenceLimit: model.deformationMode === "rigid" ? 1 : 4, voxelCount: voxelModeMap().size, jointBlend: model.deformationMode === "rigid" ? 0 : voxelModeSortedCubes().some(cube => cube.weights?.length) ? "manual-and-automatic" : "automatic-envelopes" },
    joints,
    bones
  };
}

function voxelModeBlenderScenePayload(geometryMode = "surface") {
  const model = voxelModel();
  const bones = voxelModeArmatureBones();
  const boneIds = new Set(bones.map(bone => bone.id));
  const exportNames = voxelModeExportArmatureNames(bones);
  const manifest = voxelModeArmatureManifest(geometryMode, exportNames);
  const boneIndexById = new Map(bones.map((bone, index) => [bone.id, index]));
  const deformBones = bones.filter(bone => bone.deform !== false);
  const fallbackBone = deformBones[0] || bones[0];
  const fallbackBoneId = fallbackBone?.id || "";
  const materialIndexByKey = new Map();
  const materials = [];
  const materialIndex = cube => {
    const colorValue = isHexColor(cube.color) ? cube.color.toLowerCase() : "#ffffff";
    const material = VOXEL_MODE_MATERIALS.includes(cube.material) ? cube.material : "matte";
    const key = `${material}|${colorValue}`;
    if (!materialIndexByKey.has(key)) {
      materialIndexByKey.set(key, materials.length);
      materials.push([voxelModeMaterialName(colorValue, material), colorValue, material]);
    }
    return materialIndexByKey.get(key);
  };
  const compactWeights = (cube, point, requestedBoneId) => {
    const source = { ...cube, boneId: requestedBoneId }, painted = Array.isArray(cube.weights) && cube.weights.length > 0;
    let influences = model.deformationMode === "rigid" ? [{ boneId: requestedBoneId, weight: 1 }] : voxelModeCubeInfluences(source, point);
    influences = influences.filter(item => boneIndexById.has(item.boneId) && voxelModeBoneById(item.boneId)?.deform !== false).slice(0, 4);
    if (!influences.length && fallbackBoneId && !painted) influences = [{ boneId: fallbackBoneId, weight: 1 }];
    const total = influences.reduce((sum, item) => sum + Math.max(0, Number(item.weight) || 0), 0), scale = total > 1 ? 1 / total : 1;
    return influences.map(item => [boneIndexById.get(item.boneId), Number((Math.max(0, Number(item.weight) || 0) * scale).toFixed(8))]);
  };
  const cubes = voxelModeSortedCubes().map(cube => {
    const partBone = voxelModeBoneByPartId(cube.partId);
    const requestedBoneId = boneIds.has(cube.boneId) && voxelModeBoneById(cube.boneId)?.deform !== false ? cube.boneId : partBone?.deform !== false && boneIds.has(partBone?.id) ? partBone.id : fallbackBoneId;
    const corners = [
      { x: cube.x, y: cube.y, z: cube.z },
      { x: cube.x + 1, y: cube.y, z: cube.z },
      { x: cube.x + 1, y: cube.y + 1, z: cube.z },
      { x: cube.x, y: cube.y + 1, z: cube.z },
      { x: cube.x, y: cube.y, z: cube.z + 1 },
      { x: cube.x + 1, y: cube.y, z: cube.z + 1 },
      { x: cube.x + 1, y: cube.y + 1, z: cube.z + 1 },
      { x: cube.x, y: cube.y + 1, z: cube.z + 1 }
    ];
    const cornerWeights = corners.map(point => compactWeights(cube, point, requestedBoneId));
    const first = JSON.stringify(cornerWeights[0]);
    const weights = cornerWeights.every(item => JSON.stringify(item) === first) ? cornerWeights[0] : cornerWeights;
    return [cube.x, cube.y, cube.z, materialIndex(cube), boneIndexById.get(requestedBoneId) ?? 0, weights];
  });
  const ikChains = (voxelModeArmature().ikChains || []).map(chain => ({
    upperBoneId: chain.upperBoneId, endBoneId: chain.endBoneId, footBoneId: chain.footBoneId || "",
    target: voxelModeExportPoint(chain.target, model).blender,
    pole: voxelModeExportPoint(chain.pole, model).blender,
    ...(chain.enabled === false ? { enabled: false } : {})
  }));
  const hasPose = voxelModeParts().some(part => ["x","y","z"].some(axis => Math.abs(Number(part.translation?.[axis]) || 0)>1e-6 || Math.abs(Number(part.rotation?.[axis]) || 0)>1e-6 || Math.abs((Number(part.scale?.[axis]) || 1)-1)>1e-6));
  const poseSkin = (ikChains.length || hasPose) && typeof voxelModeBoneMatrices === "function" ? Array.from(voxelModeBoneMatrices(true).skin, ([id, matrix]) => ({ id, matrix })) : [];
  return {
    format: "pixelbug-blender-scene",
    version: 1,
    sourceId: model.sourceId,
    name: manifest.name,
    dimensions: manifest.dimensions,
    geometry: geometryMode,
    deformation: model.deformationMode === "rigid" ? "rigid" : "smooth",
    materials,
    bones: manifest.bones.map(item => {
      const bone = voxelModeBoneById(item.id);
      if (!bone?.rotationLimits) return item;
      const rest = typeof voxelModeBoneRestMatrix === "function" ? voxelModeBoneRestMatrix(bone) : voxelModeBoneMatrices(true).rest.get(item.id);
      return { ...item, rotationLimits: Object.fromEntries(Object.entries(bone.rotationLimits).map(([axis,range]) => [axis, axis === "x" ? { ...range } : { min:-range.max, max:-range.min }])), limitZ: [rest[8],-rest[10],-rest[9]] };
    }),
    ikChains,
    poseSkin,
    cubes
  };
}

// Animation payload
function voxelModeBlenderAnimationPayload() {
  const model = voxelModel(), frames = model.animationFrames || [], bones = voxelModeArmatureBones();
  if (frames.length < 2 || frames.some(frame => !frame.poses)) throw new Error("Record at least two complete pose frames before exporting Blender animation.");
  if (frames.length * voxelModeSortedCubes().length > 2000000) throw new Error("This animation has too much voxel data for a single Blender rig export.");
  const cubeKey = cube => `${cube.x},${cube.y},${cube.z}`;
  const cubeValue = cube => JSON.stringify([cube.color, cube.material || "matte", cube.partId, cube.boneId || "", (cube.weights || []).map(item => [item.boneId,item.weight]).sort((a,b)=>a[0].localeCompare(b[0]))]);
  const reference = new Map(voxelModeSortedCubes().map(cube => [cubeKey(cube), cubeValue(cube)]));
  if (frames.some(frame => frame.cubes.length !== reference.size || frame.cubes.some(cube => reference.get(cubeKey(cube)) !== cubeValue(cube)))) throw new Error("Blender animation needs the same voxel geometry, colors and weights in every frame. Use the rig-only script or another animation export for changing voxels.");
  const loop = model.animationLoopMode || "loop", motion = model.animationInterpolation || "step";
  const order = frames.map((_,index)=>index);
  if (loop === "pingpong") for (let index=frames.length-2;index>0;index--) order.push(index);
  let elapsed = 0;
  const samples = [];
  const add = (poses, milliseconds) => {
    if ((samples.length+1)*bones.length > 24000 || samples.length >= 2000) throw new Error("This animation contains too many bone keys. Shorten the timeline before export.");
    const skin = Array.from(voxelModeBoneMatrices(true, poses).skin, ([id,matrix])=>({id,matrix}));
    samples.push({milliseconds,skin});
  };
  order.forEach((index, position) => {
    const frame = frames[index], duration = Math.max(40,Math.min(2000,Number(frame.duration)||120));
    const next = order[position+1] ?? (loop === "once" ? index : 0);
    add(frame.poses,elapsed);
    if (motion !== "step" && index !== next) {
      const count = Math.max(1,Math.min(8,Math.ceil(duration/40)));
      for (let sample=1;sample<count;sample++) {
        const amount=sample/count;
        const progress=motion==="curve" ? VoxelFeatures.poseTransitionProgress(frames,index,next,amount,loop) : amount;
        add(VoxelFeatures.poseLerp(frame.poses,frames[next].poses,progress),elapsed+duration*amount);
      }
    }
    elapsed += duration;
  });
  add(frames[loop==="once" ? order.at(-1) : 0].poses,elapsed);
  return { name:`${model.armature?.name || "Voxel Armature"} Animation`, fps:24, loop, interpolation:motion==="step"?"CONSTANT":"LINEAR", duration:elapsed, sourceFrameCount:frames.length, samples };
}

function buildVoxelModeBlenderScript(geometryMode = "surface", includeAnimation = false) {
  const animation = includeAnimation ? voxelModeBlenderAnimationPayload() : null;
  const payload = voxelModeBlenderScenePayload(geometryMode);
  if (animation) payload.animation = animation;
  const encoded = bytesToBase64(new TextEncoder().encode(JSON.stringify(payload)));
  const payloadLines = encoded.match(/.{1,120}/g) || [""];
  const packed = payloadLines.map(line => `    "${line}"`).join("\n");
  let script = `import base64\nimport json\nimport math\nimport bpy\nfrom mathutils import Matrix, Vector\n\nPAYLOAD = (\n${packed}\n)\nDATA = json.loads(base64.b64decode(PAYLOAD).decode("utf-8"))\nSOURCE_ID = str(DATA.get("sourceId") or "pixelbug")\nHEIGHT = float(DATA.get("dimensions", [1, 1, 1])[1])\n\ndef clean_mode():\n    active = bpy.context.view_layer.objects.active\n    if active and active.mode != "OBJECT":\n        try:\n            bpy.ops.object.mode_set(mode="OBJECT")\n        except RuntimeError:\n            pass\n    bpy.ops.object.select_all(action="DESELECT")\n\ndef remove_previous():\n    for collection in list(bpy.data.collections):\n        if str(collection.get("pixel_bug_source_id", "")) != SOURCE_ID:\n            continue\n        for obj in list(collection.objects):\n            bpy.data.objects.remove(obj, do_unlink=True)\n        bpy.data.collections.remove(collection)\n    for datablocks in (bpy.data.meshes, bpy.data.armatures, bpy.data.materials):\n        for block in list(datablocks):\n            if str(block.get("pixel_bug_source_id", "")) == SOURCE_ID and block.users == 0:\n                datablocks.remove(block)\n\ndef linear_channel(value):\n    value = max(0.0, min(float(value), 1.0))\n    return value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4\n\ndef color_value(value, alpha=1.0):\n    clean = str(value or "#ffffff").strip().lstrip("#")\n    if len(clean) != 6:\n        clean = "ffffff"\n    try:\n        channels = [int(clean[index:index + 2], 16) / 255.0 for index in (0, 2, 4)]\n    except ValueError:\n        channels = [1.0, 1.0, 1.0]\n    return tuple(linear_channel(channel) for channel in channels) + (float(alpha),)\n\ndef set_socket(shader, names, value):\n    if not shader:\n        return\n    for name in names:\n        socket = shader.inputs.get(name)\n        if socket:\n            socket.default_value = value\n            return\n\ndef create_material(item):\n    name, hex_color, kind = item\n    alpha = 0.46 if kind == "glass" else 1.0\n    rgba = color_value(hex_color, alpha)\n    material = bpy.data.materials.new(name=str(name)[:63])\n    material["pixel_bug_source_id"] = SOURCE_ID\n    material["pixel_bug_color"] = str(hex_color)\n    material["pixel_bug_material"] = str(kind)\n    material.diffuse_color = rgba\n    material.use_nodes = True\n    shader = material.node_tree.nodes.get("Principled BSDF")\n    set_socket(shader, ("Base Color",), rgba)\n    set_socket(shader, ("Metallic",), 0.85 if kind == "metal" else 0.0)\n    set_socket(shader, ("Roughness",), 0.24 if kind == "metal" else 0.12 if kind == "glass" else 0.82)\n    set_socket(shader, ("Alpha",), alpha)\n    if kind in {"glow", "unlit"}:\n        set_socket(shader, ("Emission Color", "Emission"), rgba)\n        set_socket(shader, ("Emission Strength",), 2.0 if kind == "glow" else 1.0)\n    if kind == "glass":\n        if hasattr(material, "surface_render_method"):\n            material.surface_render_method = "DITHERED"\n        elif hasattr(material, "blend_method"):\n            material.blend_method = "BLEND"\n        if hasattr(material, "use_transparency_overlap"):\n            material.use_transparency_overlap = False\n    return material\n\ndef blender_point(point):\n    return (float(point[0]), -float(point[2]), HEIGHT - float(point[1]))\n\ndef shared_weights(value):\n    return bool(value) and isinstance(value[0], list) and len(value[0]) == 2 and isinstance(value[0][0], (int, float))\n\ndef build_mesh(collection, materials):\n    vertices = []\n    faces = []\n    face_materials = []\n    weight_buckets = {}\n    cubes = DATA.get("cubes", [])\n    occupancy = {(int(cube[0]), int(cube[1]), int(cube[2])): int(cube[4]) for cube in cubes}\n    face_data = (\n        ((0, 1, 0), (2, 6, 7, 3)),\n        ((0, -1, 0), (4, 5, 1, 0)),\n        ((0, 0, 1), (7, 6, 5, 4)),\n        ((0, 0, -1), (1, 2, 3, 0)),\n        ((1, 0, 0), (5, 6, 2, 1)),\n        ((-1, 0, 0), (3, 7, 4, 0)),\n    )\n    exposed_only = DATA.get("geometry") == "surface"\n    rigid = DATA.get("deformation") == "rigid"\n    for cube in cubes:\n        x, y, z, material_index, bone_index, weights = cube\n        visible_faces = []\n        for direction, corners in face_data:\n            neighbor = occupancy.get((int(x + direction[0]), int(y + direction[1]), int(z + direction[2])))\n            if not exposed_only or neighbor is None or rigid and neighbor != int(bone_index):\n                visible_faces.append(corners)\n        if not visible_faces:\n            continue\n        points = (\n            (x, y, z),\n            (x + 1, y, z),\n            (x + 1, y + 1, z),\n            (x, y + 1, z),\n            (x, y, z + 1),\n            (x + 1, y, z + 1),\n            (x + 1, y + 1, z + 1),\n            (x, y + 1, z + 1),\n        )\n        start = len(vertices)\n        vertices.extend(blender_point(point) for point in points)\n        weight_sets = [weights] * 8 if shared_weights(weights) else weights\n        for corner_index, assignments in enumerate(weight_sets):\n            vertex_index = start + corner_index\n            for assignment in assignments:\n                group_index = int(assignment[0])\n                weight = round(float(assignment[1]), 8)\n                weight_buckets.setdefault(group_index, {}).setdefault(weight, []).append(vertex_index)\n        for corners in visible_faces:\n            faces.append(tuple(start + corner for corner in corners))\n            face_materials.append(int(material_index))\n    mesh = bpy.data.meshes.new("Pixel Bug Voxel Mesh")\n    mesh["pixel_bug_source_id"] = SOURCE_ID\n    mesh.from_pydata(vertices, [], faces)\n    mesh.update()\n    obj = bpy.data.objects.new("Pixel Bug Voxel Model", mesh)\n    obj["pixel_bug_source_id"] = SOURCE_ID\n    obj["pixel_bug_geometry"] = str(DATA.get("geometry") or "surface")\n    obj["pixel_bug_deformation"] = str(DATA.get("deformation") or "smooth")\n    collection.objects.link(obj)\n    for material in materials:\n        mesh.materials.append(material)\n    for polygon, material_index in zip(mesh.polygons, face_materials):\n        polygon.material_index = material_index\n        polygon.use_smooth = False\n    return obj, weight_buckets\n\ndef build_armature(collection):\n    armature_data = bpy.data.armatures.new(str(DATA.get("name") or "Pixel Bug Armature")[:63])\n    armature_data["pixel_bug_source_id"] = SOURCE_ID\n    armature = bpy.data.objects.new(str(DATA.get("name") or "Pixel Bug Armature")[:63], armature_data)\n    armature["pixel_bug_source_id"] = SOURCE_ID\n    collection.objects.link(armature)\n    armature.show_in_front = True\n    armature_data.display_type = "OCTAHEDRAL"\n    bpy.context.view_layer.objects.active = armature\n    armature.select_set(True)\n    bpy.ops.object.mode_set(mode="EDIT")\n    created = {}\n    bones = DATA.get("bones", [])\n    for item in bones:\n        bone = armature_data.edit_bones.new(str(item.get("name") or "Bone")[:63])\n        bone.head = tuple(float(value) for value in item.get("headBlender", [0, 0, 0])[:3])\n        bone.tail = tuple(float(value) for value in item.get("tailBlender", [0, 0, 1])[:3])\n        if (bone.tail - bone.head).length < 0.0001:\n            bone.tail.z += 0.1\n        bone.roll = math.radians(float(item.get("rollDegrees", 0.0)))\n        if item.get("limitZ"):\n            bone.align_roll(Vector(item["limitZ"]))\n        bone.use_deform = bool(item.get("deform", True))\n        created[str(item.get("id") or bone.name)] = bone\n    for item in bones:\n        bone = created.get(str(item.get("id") or ""))\n        parent = created.get(str(item.get("parentBoneId") or ""))\n        if not bone or not parent:\n            continue\n        bone.parent = parent\n        connected = bool(item.get("connected", False)) and (bone.head - parent.tail).length <= 0.0001\n        bone.use_connect = connected\n        if connected:\n            bone.head = parent.tail\n    # Target controls\n    for chain in DATA.get("ikChains", []):\n        end = created.get(chain["endBoneId"])\n        upper = created.get(chain["upperBoneId"])\n        if not end or not upper or end.parent != upper:\n            continue\n        size = max(0.2, min(upper.length, end.length) * 0.4)\n        target = armature_data.edit_bones.new(end.name + " IK")\n        target.head = Vector(chain["target"])\n        foot = created.get(chain.get("footBoneId"))\n        if foot and foot.parent == end:\n            target.tail = target.head + (foot.tail - foot.head)\n            target.roll = foot.roll\n        else:\n            target.tail = target.head + Vector((0, 0, size))\n        target.use_deform = False\n        pole = armature_data.edit_bones.new(end.name + " Pole")\n        pole.head = Vector(chain["pole"])\n        pole.tail = pole.head + Vector((0, 0, size))\n        pole.use_deform = False\n        chain["targetName"] = target.name\n        chain["poleName"] = pole.name\n    bpy.ops.object.mode_set(mode="OBJECT")\n    for item in bones:\n        data_bone = armature_data.bones.get(str(item.get("name") or "Bone")[:63])\n        if data_bone:\n            data_bone["pixel_bug_bone_id"] = str(item.get("id") or "")\n            data_bone["pixel_bug_part_id"] = str(item.get("partId") or "")\n            data_bone.use_deform = bool(item.get("deform", True))\n    return armature\n\n# Pose restoration\ndef restore_pose(armature):\n    skin = {item["id"]: item["matrix"] for item in DATA.get("poseSkin", [])}\n    if not skin:\n        return\n    convert = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, -1, 0, HEIGHT), (0, 0, 0, 1)))\n    inverse = convert.inverted()\n    bones = sorted(armature.pose.bones, key=lambda bone: len(bone.parent_recursive))\n    for bone in bones:\n        values = skin.get(bone.bone.get("pixel_bug_bone_id"))\n        if not values or len(values) != 16:\n            continue\n        transform = Matrix(tuple(tuple(values[c * 4 + r] for c in range(4)) for r in range(4)))\n        if any(item.get("id") == bone.bone.get("pixel_bug_bone_id") and item.get("rotationLimits") for item in DATA.get("bones", [])):\n            bone.rotation_mode = "XYZ"\n        bone.matrix = convert @ transform @ inverse @ bone.bone.matrix_local\n        bpy.context.view_layer.update()\n\n# Pole calibration\ndef calibrate_pole(armature, upper, lower, constraint, target, pole):\n    bpy.context.view_layer.update()\n    origin = upper.head.copy()\n    direction = target.head - origin\n    if direction.length < 0.0001:\n        direction = upper.tail - origin\n    if direction.length < 0.0001:\n        return\n    direction.normalize()\n    first, second = (upper.tail - upper.head).length, (lower.tail - lower.head).length\n    reach = (abs(first - second) + first + second) * 0.5\n    previous = target.location.copy()\n    probe = origin + direction * reach\n    target.location = target.bone.matrix_local.to_3x3().inverted() @ (probe - target.bone.head_local)\n    bpy.context.view_layer.update()\n    axis = (target.head - upper.head).normalized()\n    toward = pole.head - upper.head\n    desired = toward - axis * toward.dot(axis)\n    if desired.length < 0.0001:\n        target.location = previous\n        bpy.context.view_layer.update()\n        return\n    desired.normalize()\n    def evaluate(angle):\n        constraint.pole_angle = angle\n        bpy.context.view_layer.update()\n        delta = upper.tail - upper.head\n        bend = delta - axis * delta.dot(axis)\n        if bend.length < 0.0001:\n            return -2, 0\n        bend.normalize()\n        return bend.dot(desired), math.atan2(axis.dot(bend.cross(desired)), bend.dot(desired))\n    angles = [0, math.pi / 2, -math.pi / 2, math.pi]\n    scored = [(evaluate(angle)[0], angle) for angle in angles]\n    _, best = max(scored)\n    _, difference = evaluate(best)\n    for candidate in (best + difference, best - difference):\n        angle = math.atan2(math.sin(candidate), math.cos(candidate))\n        scored.append((evaluate(angle)[0], angle))\n    constraint.pole_angle = max(scored)[1]\n    target.location = previous\n    bpy.context.view_layer.update()\n\n# Live constraints\ndef drive_influence(constraint, armature, lower, inverse=False):\n    driver = constraint.driver_add("influence").driver\n    driver.type = "SCRIPTED"\n    variable = driver.variables.new()\n    variable.name = "mode"\n    variable.type = "SINGLE_PROP"\n    variable.targets[0].id = armature\n    variable.targets[0].data_path = lower.path_from_id() + '["IK"]'\n    driver.expression = "1.0-mode" if inverse else "mode"\n\ndef build_ik(armature):\n    pose = armature.pose.bones\n    by_id = {bone.bone.get("pixel_bug_bone_id"): bone for bone in pose if bone.bone.get("pixel_bug_bone_id")}\n    for chain in DATA.get("ikChains", []):\n        upper = by_id.get(chain["upperBoneId"])\n        lower = by_id.get(chain["endBoneId"])\n        target = pose.get(chain.get("targetName", ""))\n        pole = pose.get(chain.get("poleName", ""))\n        if not upper or not lower or not target or not pole:\n            continue\n        upper.ik_stretch = 0\n        lower.ik_stretch = 0\n        constraint = lower.constraints.new("IK")\n        constraint.name = "Pixel Bug Limb IK"\n        constraint.target = armature\n        constraint.subtarget = target.name\n        constraint.pole_target = armature\n        constraint.pole_subtarget = pole.name\n        constraint.chain_count = 2\n        constraint.use_tail = True\n        constraint.use_stretch = False\n        constraint.iterations = 128\n        calibrate_pole(armature, upper, lower, constraint, target, pole)\n        lower["IK"] = 1.0 if chain.get("enabled", True) else 0.0\n        lower.id_properties_ui("IK").update(min=0.0, max=1.0, description="0 = FK, 1 = IK")\n        constraint.influence = lower["IK"]\n        drive_influence(constraint, armature, lower)\n        if DATA.get("deformation") == "smooth":\n            upper.bone.bbone_segments = 4\n            lower.bone.bbone_segments = 4\n            upper.bone.bbone_handle_type_start = "ABSOLUTE"\n            upper.bone.bbone_handle_type_end = "TANGENT"\n            upper.bone.bbone_custom_handle_end = lower.bone\n            lower.bone.bbone_handle_type_start = "TANGENT"\n            lower.bone.bbone_custom_handle_start = upper.bone\n            lower.bone.bbone_handle_type_end = "ABSOLUTE"\n        foot = by_id.get(chain.get("footBoneId"))\n        if foot and foot.parent == lower:\n            orientation = foot.constraints.new("COPY_ROTATION")\n            orientation.name = "Pixel Bug Foot Orientation"\n            orientation.target = armature\n            orientation.subtarget = target.name\n            orientation.target_space = "POSE"\n            orientation.owner_space = "POSE"\n            orientation.influence = lower["IK"]\n            drive_influence(orientation, armature, lower)\n        for control in (target, pole):\n            control.bone.use_deform = False\n            control.bone["pixel_bug_ik_control"] = True\n            if hasattr(control.bone, "color"):\n                control.bone.color.palette = "THEME04" if control == target else "THEME03"\n    bpy.context.view_layer.update()\n\n# Joint limits\ndef build_limits(armature):\n    by_id = {bone.bone.get("pixel_bug_bone_id"): bone for bone in armature.pose.bones}\n    limb_modes = {}\n    for chain in DATA.get("ikChains", []):\n        lower = by_id.get(chain["endBoneId"])\n        if lower and "IK" in lower:\n            limb_modes[chain["upperBoneId"]] = lower\n            limb_modes[chain["endBoneId"]] = lower\n    for item in DATA.get("bones", []):\n        ranges = item.get("rotationLimits")\n        bone = by_id.get(item["id"])\n        if not ranges or not bone:\n            continue\n        bone.rotation_mode = "XYZ"\n        constraint = bone.constraints.new("LIMIT_ROTATION")\n        constraint.name = "Pixel Bug Joint Limits"\n        constraint.owner_space = "LOCAL"\n        constraint.use_transform_limit = True\n        for axis, bounds in ranges.items():\n            minimum = math.radians(bounds["min"])\n            maximum = math.radians(bounds["max"])\n            setattr(constraint, "use_limit_" + axis, True)\n            setattr(constraint, "min_" + axis, minimum)\n            setattr(constraint, "max_" + axis, maximum)\n            setattr(bone, "use_ik_limit_" + axis, True)\n            setattr(bone, "ik_min_" + axis, minimum)\n            setattr(bone, "ik_max_" + axis, maximum)\n            if abs(maximum-minimum) < 1e-8 and abs(minimum) < 1e-8:\n                setattr(bone, "lock_ik_" + axis, True)\n        lower = limb_modes.get(item["id"])\n        if lower:\n            constraint.influence = 1.0 - lower["IK"]\n            drive_influence(constraint, armature, lower, True)\n    bpy.context.view_layer.update()\n\ndef bind_mesh(mesh_obj, armature, weight_buckets):\n    groups = []\n    for item in DATA.get("bones", []):\n        groups.append(mesh_obj.vertex_groups.new(name=str(item.get("name") or "Bone")[:63]))\n    for group_index, buckets in weight_buckets.items():\n        if group_index < 0 or group_index >= len(groups):\n            continue\n        group = groups[group_index]\n        for weight, indices in buckets.items():\n            if indices and weight > 0:\n                group.add(indices, float(weight), "REPLACE")\n    modifier = mesh_obj.modifiers.new("Pixel Bug Armature", "ARMATURE")\n    modifier.object = armature\n    modifier.use_vertex_groups = True\n    mesh_obj.parent = armature\n\ndef finish_import(mesh_obj, armature):\n    bpy.ops.object.select_all(action="DESELECT")\n    mesh_obj.select_set(True)\n    armature.select_set(True)\n    bpy.context.view_layer.objects.active = armature\n    bpy.context.scene.frame_set(1)\n    print(f"Pixel Bug imported {len(mesh_obj.data.vertices)} vertices, {len(mesh_obj.data.polygons)} faces, and {len(armature.data.bones)} bones.")\n\nclean_mode()\nremove_previous()\ncollection = bpy.data.collections.new(str(DATA.get("name") or "Pixel Bug Rig")[:63])\ncollection["pixel_bug_source_id"] = SOURCE_ID\nbpy.context.scene.collection.children.link(collection)\nmaterials = [create_material(item) for item in DATA.get("materials", [])]\narmature = build_armature(collection)\nrestore_pose(armature)\nbuild_ik(armature)\nbuild_limits(armature)\nmesh_obj, weight_buckets = build_mesh(collection, materials)\nbind_mesh(mesh_obj, armature, weight_buckets)\nfinish_import(mesh_obj, armature)\n`;
  if (animation) script += "\n# Animation action\ndef build_animation(armature):\n    clip = DATA[\"animation\"]\n    scene = bpy.context.scene\n    scene.render.fps = clip[\"fps\"]\n    scene.render.fps_base = 1.0\n    for bone in armature.pose.bones:\n        if \"IK\" in bone:\n            bone[\"IK\"] = 0.0\n    armature.update_tag()\n    bpy.context.view_layer.update()\n    convert = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, -1, 0, HEIGHT), (0, 0, 0, 1)))\n    inverse = convert.inverted()\n    bones = [bone for bone in armature.pose.bones if bone.bone.get(\"pixel_bug_bone_id\")]\n    previous = {}\n    for sample in clip[\"samples\"]:\n        frame = 1 + sample[\"milliseconds\"] * clip[\"fps\"] / 1000\n        matrices = {}\n        for item in sample[\"skin\"]:\n            values = item[\"matrix\"]\n            transform = Matrix(tuple(tuple(values[c * 4 + r] for c in range(4)) for r in range(4)))\n            matrices[item[\"id\"]] = convert @ transform @ inverse\n        desired = {bone.name: matrices[bone.bone[\"pixel_bug_bone_id\"]] @ bone.bone.matrix_local for bone in bones}\n        for bone in bones:\n            kwargs = {}\n            if bone.parent:\n                kwargs = {\"parent_matrix\": desired[bone.parent.name], \"parent_matrix_local\": bone.parent.bone.matrix_local}\n            local = bone.bone.convert_local_to_pose(desired[bone.name], bone.bone.matrix_local, invert=True, **kwargs)\n            location, rotation, scale = local.decompose()\n            bone.location = location\n            bone.scale = scale\n            if bone.rotation_mode == \"XYZ\":\n                euler = rotation.to_euler(\"XYZ\", previous[bone.name]) if bone.name in previous else rotation.to_euler(\"XYZ\")\n                bone.rotation_euler = euler\n                previous[bone.name] = euler.copy()\n                rotation_path = \"rotation_euler\"\n            else:\n                bone.rotation_mode = \"QUATERNION\"\n                if bone.name in previous and rotation.dot(previous[bone.name]) < 0:\n                    rotation.negate()\n                bone.rotation_quaternion = rotation\n                previous[bone.name] = rotation.copy()\n                rotation_path = \"rotation_quaternion\"\n            for channel in (\"location\", rotation_path, \"scale\"):\n                bone.keyframe_insert(data_path=channel, frame=frame, group=bone.name)\n    action = armature.animation_data.action\n    action.name = clip[\"name\"]\n    curves = getattr(action, \"fcurves\", None)\n    if curves is None:\n        curves = action.layers[0].strips[0].channelbag(armature.animation_data.action_slot).fcurves\n    for curve in curves:\n        for key in curve.keyframe_points:\n            key.interpolation = clip[\"interpolation\"]\n        curve.update()\n    scene.frame_start = 1\n    end = 1 + clip[\"duration\"] * clip[\"fps\"] / 1000\n    scene.frame_end = max(2, math.ceil(end - 1e-8) - (0 if clip[\"loop\"] == \"once\" else 1))\n    scene.frame_set(1)\n    print(f\"Pixel Bug animation: {clip['sourceFrameCount']} pose frames, {len(clip['samples'])} sampled keys, {clip['duration']} ms.\")\n\nbuild_animation(armature)\n";
  return { script, payload, byteLength: new TextEncoder().encode(script).byteLength };
}

function buildVoxelModeRiggedGLB(sourceQuads = null, geometryMode = "cubes") {
  const model = voxelModel();
  const parts = voxelModeArmatureParts();
  const bones = voxelModeArmatureBones();
  const boneByPart = new Map(bones.map(bone => [bone.partId, bone]));
  const partByBone = new Map(bones.map(bone => [bone.id, voxelModePartById(bone.partId)]));
  const jointById = new Map(voxelModeArmatureJoints().map(joint => [joint.id, joint]));
  const exportNames = voxelModeExportArmatureNames(bones);
  const manifest = voxelModeArmatureManifest(geometryMode, exportNames);
  const fallbackBoneId = bones[0]?.id || "";
  const quads = Array.isArray(sourceQuads) ? sourceQuads : voxelModeRigExportQuads(geometryMode);
  const boneIds = new Set(bones.map(bone => bone.id));
  const rootBones = bones.filter(bone => !boneIds.has(bone.parentBoneId));
  const boneById = new Map(bones.map(bone => [bone.id, bone]));
  const jointSlotByBone = new Map(bones.map((bone, index) => [bone.id, index]));
  const restWorldByBone = new Map(bones.map(bone => [bone.id, voxelModeBoneRestMatrix(bone)]));
  const localRestByBone = new Map(bones.map(bone => {
    const parent = boneById.get(bone.parentBoneId);
    const restWorld = restWorldByBone.get(bone.id) || voxelModeMatrixIdentity();
    return [bone.id, parent ? voxelModeMatrixMultiply(voxelModeMatrixInverse(restWorldByBone.get(parent.id) || voxelModeMatrixIdentity()), restWorld) : restWorld];
  }));
  const restTrsByBone = new Map(bones.map(bone => [bone.id, voxelModeMatrixDecompose(localRestByBone.get(bone.id) || voxelModeMatrixIdentity())]));
  const posedTrs = (bone, pose = {}) => voxelModeMatrixDecompose(voxelModeMatrixMultiply(localRestByBone.get(bone.id) || voxelModeMatrixIdentity(), voxelModeBonePoseMatrix(pose)));
  const buckets = new Map();
  quads.forEach(quad => {
    const key = voxelModeRigMaterialKey(quad);
    if (!buckets.has(key)) buckets.set(key, { sample: quad, positions: [], normals: [], joints: [], weights: [] });
    const bucket = buckets.get(key);
    const editorPoints = voxelModeQuadEditorPoints(quad).map(point => ({ x: point[0], y: point[1], z: point[2] })).reverse();
    const points = editorPoints.map(point => [point.x, model.height - point.y, point.z]);
    const normal = voxelModeTriangleNormal(points[0], points[1], points[2]);
    const requestedBoneId = boneIds.has(quad.boneId) ? quad.boneId : boneByPart.get(quad.partId)?.id || fallbackBoneId;
    const sourceCube = { boneId: requestedBoneId, partId: quad.partId, x: quad.x ?? quad.u ?? 0, y: quad.y ?? quad.v ?? 0, z: quad.z ?? 0, weights: quad.weights };
    [0, 1, 2, 0, 2, 3].forEach(index => {
      const influences = voxelModel().deformationMode === "rigid" ? [{ boneId: requestedBoneId, weight: 1 }] : voxelModeCubeInfluences(sourceCube, editorPoints[index]);
      const resolved = influences.length ? influences : [{ boneId: requestedBoneId, weight: 1 }];
      const total = resolved.reduce((sum, item) => sum + item.weight, 0) || 1;
      const joints = resolved.slice(0, 4).map(item => jointSlotByBone.get(item.boneId) ?? 0);
      const weights = resolved.slice(0, 4).map(item => item.weight / total);
      while (joints.length < 4) joints.push(0);
      while (weights.length < 4) weights.push(0);
      bucket.positions.push(...points[index]);
      bucket.normals.push(...normal);
      bucket.joints.push(...joints);
      bucket.weights.push(...weights);
    });
  });
  const chunks = [];
  let byteLength = 0;
  const append = typed => {
    const aligned = alignVoxelBytes(byteLength);
    if (aligned > byteLength) chunks.push({ offset: byteLength, bytes: new Uint8Array(aligned - byteLength) });
    byteLength = aligned;
    const bytes = new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength);
    chunks.push({ offset: byteLength, bytes });
    const result = { byteOffset: byteLength, byteLength: bytes.byteLength };
    byteLength += bytes.byteLength;
    return result;
  };
  const bufferViews = [];
  const accessors = [];
  const materials = Array.from(buckets.values(), bucket => voxelModeRigMaterial(bucket.sample));
  const primitives = [];
  const jointCount = bones.length;
  const JointArray = jointCount > 255 ? Uint16Array : Uint8Array;
  const jointComponentType = jointCount > 255 ? 5123 : 5121;
  Array.from(buckets.values()).forEach((bucket, materialIndex) => {
    const arrays = [new Float32Array(bucket.positions), new Float32Array(bucket.normals), new JointArray(bucket.joints), new Float32Array(bucket.weights)];
    const views = arrays.map(array => bufferViews.push({ buffer: 0, ...append(array), target: 34962 }) - 1);
    const values = bucket.positions;
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let index = 0; index < values.length; index += 3) {
      for (let axis = 0; axis < 3; axis++) {
        min[axis] = Math.min(min[axis], values[index + axis]);
        max[axis] = Math.max(max[axis], values[index + axis]);
      }
    }
    const count = values.length / 3;
    primitives.push({
      attributes: {
        POSITION: accessors.push({ bufferView: views[0], componentType: 5126, count, type: "VEC3", min, max }) - 1,
        NORMAL: accessors.push({ bufferView: views[1], componentType: 5126, count, type: "VEC3" }) - 1,
        JOINTS_0: accessors.push({ bufferView: views[2], componentType: jointComponentType, count, type: "VEC4" }) - 1,
        WEIGHTS_0: accessors.push({ bufferView: views[3], componentType: 5126, count, type: "VEC4" }) - 1
      },
      material: materialIndex,
      mode: 4
    });
  });
  const gltfSpaceMatrix = voxelModeMatrixMultiply(voxelModeMatrixTranslation(0, model.height, 0), voxelModeMatrixScale(1, -1, 1));
  const inverseMatrices = new Float32Array(jointCount * 16);
  bones.forEach((bone, index) => {
    const restWorld = restWorldByBone.get(bone.id) || voxelModeMatrixIdentity();
    inverseMatrices.set(voxelModeMatrixInverse(voxelModeMatrixMultiply(gltfSpaceMatrix, restWorld)), index * 16);
  });
  const inverseView = bufferViews.push({ buffer: 0, ...append(inverseMatrices) }) - 1;
  const inverseAccessor = accessors.push({ bufferView: inverseView, componentType: 5126, count: jointCount, type: "MAT4" }) - 1;
  const nodes = [{ mesh: 0, skin: 0, name: "Voxel Model", extras: { pixelBugRole: "skinned-voxel-mesh", pixelBugSourceId: model.sourceId, geometry: geometryMode } }];
  const armatureRootIndex = 1;
  const boneNodeStart = 2;
  const boneNodeIndex = new Map(bones.map((bone, index) => [bone.id, boneNodeStart + index]));
  nodes.push({
    name: "Armature Space",
    translation: [0, model.height, 0],
    scale: [1, -1, 1],
    children: rootBones.map(bone => boneNodeIndex.get(bone.id)),
    extras: { pixelBugRole: "armature-root", pixelBugSourceId: model.sourceId }
  });
  bones.forEach(bone => {
    const part = partByBone.get(bone.id);
    const children = bones.filter(item => item.parentBoneId === bone.id).map(item => boneNodeIndex.get(item.id));
    const head = jointById.get(bone.headJointId)?.position || part?.pivot || model.origin;
    const restTrs = restTrsByBone.get(bone.id) || voxelModeMatrixDecompose(voxelModeMatrixIdentity());
    const node = {
      name: exportNames.get(bone.id) || bone.name,
      translation: restTrs.translation,
      rotation: restTrs.rotation,
      scale: restTrs.scale,
      extras: {
        pixelBugRole: "bone",
        pixelBugSourceId: model.sourceId,
        pixelBugBoneId: bone.id,
        pixelBugPartId: bone.partId,
        pivot: [head.x, head.y, head.z],
        rollDegrees: Number(bone.roll) || 0,
        deform: bone.deform !== false,
        rigidVoxelCount: manifest.bones.find(item => item.id === bone.id)?.boundVoxelCount || 0
      }
    };
    if (children.length) node.children = children;
    nodes.push(node);
  });
  const skeletonNodeIndex = armatureRootIndex;
  const jointNodes = bones.map(bone => boneNodeIndex.get(bone.id));
  const animations = [];
  const storedFrames = voxelModeAnimationFrames();
  const poseFrames = storedFrames.length && storedFrames.every(frameData => frameData.poses) ? storedFrames : [];
  if (poseFrames.length) {
    const timesList = [];
    let elapsed = 0;
    poseFrames.forEach(frameData => {
      timesList.push(elapsed);
      elapsed += Math.max(40, Number(frameData.duration) || 120) / 1000;
    });
    timesList.push(Math.max(elapsed, 1 / 30));
    const finalFrame = model.animationLoopMode === "loop" ? poseFrames[0] : poseFrames[poseFrames.length - 1];
    const keyedFrames = [...poseFrames, finalFrame];
    const times = new Float32Array(timesList);
    const timeView = bufferViews.push({ buffer: 0, ...append(times) }) - 1;
    const timeAccessor = accessors.push({ bufferView: timeView, componentType: 5126, count: times.length, type: "SCALAR", min: [0], max: [times[times.length - 1]] }) - 1;
    const samplers = [];
    const channels = [];
    bones.forEach(bone => {
      const part = partByBone.get(bone.id);
      if (!part) return;
      const nodeIndex = boneNodeIndex.get(bone.id);
      const restTrs = restTrsByBone.get(bone.id) || voxelModeMatrixDecompose(voxelModeMatrixIdentity());
      const frameTrs = keyedFrames.map(frameData => posedTrs(bone, frameData.poses?.[part.id] || {}));
      const translationValues = frameTrs.map(item => item.translation);
      if (translationValues.some(value => voxelModeTrsChanged(value, restTrs.translation))) {
        const values = new Float32Array(translationValues.flat());
        const view = bufferViews.push({ buffer: 0, ...append(values) }) - 1;
        const output = accessors.push({ bufferView: view, componentType: 5126, count: keyedFrames.length, type: "VEC3" }) - 1;
        channels.push({ sampler: samplers.push({ input: timeAccessor, output, interpolation: "STEP" }) - 1, target: { node: nodeIndex, path: "translation" } });
      }
      const quaternionValues = [];
      let previousQuaternion = null;
      frameTrs.forEach(item => {
        let quaternion = item.rotation;
        if (previousQuaternion && quaternion.reduce((sum, value, index) => sum + value * previousQuaternion[index], 0) < 0) quaternion = quaternion.map(value => -value);
        quaternionValues.push(quaternion);
        previousQuaternion = quaternion;
      });
      if (quaternionValues.some(value => voxelModeTrsChanged(value, restTrs.rotation) && voxelModeTrsChanged(value, restTrs.rotation.map(item => -item)))) {
        const values = new Float32Array(quaternionValues.flat());
        const view = bufferViews.push({ buffer: 0, ...append(values) }) - 1;
        const output = accessors.push({ bufferView: view, componentType: 5126, count: keyedFrames.length, type: "VEC4" }) - 1;
        channels.push({ sampler: samplers.push({ input: timeAccessor, output, interpolation: "STEP" }) - 1, target: { node: nodeIndex, path: "rotation" } });
      }
      const scaleValues = frameTrs.map(item => item.scale);
      if (scaleValues.some(value => voxelModeTrsChanged(value, restTrs.scale))) {
        const values = new Float32Array(scaleValues.flat());
        const view = bufferViews.push({ buffer: 0, ...append(values) }) - 1;
        const output = accessors.push({ bufferView: view, componentType: 5126, count: keyedFrames.length, type: "VEC3" }) - 1;
        channels.push({ sampler: samplers.push({ input: timeAccessor, output, interpolation: "STEP" }) - 1, target: { node: nodeIndex, path: "scale" } });
      }
    });
    if (channels.length) {
      animations.push({ name: "Voxel Armature Animation", samplers, channels, extras: { pixelBugSourceId: model.sourceId, frameDurationsMs: poseFrames.map(frameData => frameData.duration), loopMode: model.animationLoopMode || "loop" } });
      manifest.animation = { name: "Voxel Armature Animation", frameCount: poseFrames.length, durationSeconds: times[times.length - 1], loopMode: model.animationLoopMode || "loop", interpolation: "STEP" };
    }
  }
  if (!animations.length) {
    const changedBones = bones.filter(bone => {
      const part = partByBone.get(bone.id);
      return part && Math.abs(part.translation.x) + Math.abs(part.translation.y) + Math.abs(part.translation.z) + Math.abs(part.rotation.x) + Math.abs(part.rotation.y) + Math.abs(part.rotation.z) + Math.abs(part.scale.x - 1) + Math.abs(part.scale.y - 1) + Math.abs(part.scale.z - 1) > 0.0001;
    });
    if (changedBones.length) {
      const times = new Float32Array([0, 1 / 30]);
      const timeView = bufferViews.push({ buffer: 0, ...append(times) }) - 1;
      const timeAccessor = accessors.push({ bufferView: timeView, componentType: 5126, count: 2, type: "SCALAR", min: [0], max: [1 / 30] }) - 1;
      const samplers = [];
      const channels = [];
      changedBones.forEach(bone => {
        const part = partByBone.get(bone.id);
        const nodeIndex = boneNodeIndex.get(bone.id);
        const restTrs = restTrsByBone.get(bone.id) || voxelModeMatrixDecompose(voxelModeMatrixIdentity());
        const poseTrs = posedTrs(bone, part);
        if (voxelModeTrsChanged(poseTrs.translation, restTrs.translation)) {
          const values = new Float32Array([...restTrs.translation, ...poseTrs.translation]);
          const view = bufferViews.push({ buffer: 0, ...append(values) }) - 1;
          const output = accessors.push({ bufferView: view, componentType: 5126, count: 2, type: "VEC3" }) - 1;
          channels.push({ sampler: samplers.push({ input: timeAccessor, output, interpolation: "STEP" }) - 1, target: { node: nodeIndex, path: "translation" } });
        }
        const sameRotation = !voxelModeTrsChanged(poseTrs.rotation, restTrs.rotation) || !voxelModeTrsChanged(poseTrs.rotation, restTrs.rotation.map(item => -item));
        if (!sameRotation) {
          let posedRotation = poseTrs.rotation;
          if (posedRotation.reduce((sum, value, index) => sum + value * restTrs.rotation[index], 0) < 0) posedRotation = posedRotation.map(value => -value);
          const values = new Float32Array([...restTrs.rotation, ...posedRotation]);
          const view = bufferViews.push({ buffer: 0, ...append(values) }) - 1;
          const output = accessors.push({ bufferView: view, componentType: 5126, count: 2, type: "VEC4" }) - 1;
          channels.push({ sampler: samplers.push({ input: timeAccessor, output, interpolation: "STEP" }) - 1, target: { node: nodeIndex, path: "rotation" } });
        }
        if (voxelModeTrsChanged(poseTrs.scale, restTrs.scale)) {
          const values = new Float32Array([...restTrs.scale, ...poseTrs.scale]);
          const view = bufferViews.push({ buffer: 0, ...append(values) }) - 1;
          const output = accessors.push({ bufferView: view, componentType: 5126, count: 2, type: "VEC3" }) - 1;
          channels.push({ sampler: samplers.push({ input: timeAccessor, output, interpolation: "STEP" }) - 1, target: { node: nodeIndex, path: "scale" } });
        }
      });
      if (channels.length) animations.push({ name: "Voxel Pose", samplers, channels });
    }
  }
  const binLength = alignVoxelBytes(byteLength);
  const binary = new Uint8Array(binLength);
  chunks.forEach(chunk => binary.set(chunk.bytes, chunk.offset));
  const gltf = {
    asset: { version: "2.0", generator: "Pixel Bug", extras: { pixelBugSourceId: model.sourceId } },
    scene: 0,
    scenes: [{ nodes: [0, skeletonNodeIndex], extras: { pixelBugSourceId: model.sourceId } }],
    nodes,
    meshes: [{ name: "Voxel Model", primitives, extras: { pixelBugRole: "voxel-mesh", pixelBugSourceId: model.sourceId, geometry: geometryMode } }],
    skins: [{ name: manifest.name, inverseBindMatrices: inverseAccessor, joints: jointNodes, skeleton: skeletonNodeIndex, extras: { pixelBugRole: "armature", pixelBugSourceId: model.sourceId } }],
    materials,
    buffers: [{ byteLength: binLength }],
    bufferViews,
    accessors,
    extras: { pixelBug: manifest }
  };
  if (animations.length) gltf.animations = animations;
  if (materials.some(material => material.extensions?.KHR_materials_unlit)) gltf.extensionsUsed = ["KHR_materials_unlit"];
  return {
    bytes: voxelModeGlbBytes(gltf, binary),
    quadCount: quads.length,
    primitiveCount: primitives.length,
    jointCount,
    boneCount: bones.length,
    animationCount: animations.length,
    animationFrameCount: manifest.animation ? poseFrames.length : 0,
    geometryMode,
    materialCount: materials.length,
    sourceId: model.sourceId,
    manifest
  };
}

  return Object.freeze({ voxelModeQuaternion, voxelModeMatrixDecompose, voxelModeTrsChanged, voxelModeExportBoneNames, voxelModeExportParentMap, voxelModeRigCubeQuads, voxelModeRigSurfaceDescriptors, voxelModeRigSurfaceQuads, voxelModeRigExportQuads, voxelModeRigMaterialKey, voxelModeRigMaterial, voxelModeExportArmatureNames, voxelModeExportPoint, voxelModeArmatureManifest, voxelModeBlenderScenePayload, buildVoxelModeBlenderScript, buildVoxelModeRiggedGLB });
});
