const {
  beginVoxelModePreviewInteraction, moveVoxelModePreviewInteraction, endVoxelModePreviewInteraction,
  leaveVoxelModePreview, setVoxelModeCameraZoom, zoomVoxelModeCamera, handleVoxelModePreviewWheel,
  handleVoxelModeSliceWheel, adjustVoxelModeCameraZoom, ensureVoxelModeCameraVisible, fitVoxelModeCamera,
  scheduleVoxelModeCardLayout, renderVoxelMode, setVoxelModeScreen, resizeVoxelModeModel, clearVoxelModeModel,
  expandVoxelModeToOpenImportBounds, importActiveFrameToVoxelSlice, exportVoxelSliceToFrame,
  importTerrainStudioToVoxelMode, importVoxelPreviewToVoxelMode, voxelModeFrameCubesFromPreview
} = (() => {
  // Module state
  const VOXEL_MODE_SNAPSHOT_CUBE_LIMIT = 20000;
  let voxelModeLayoutFrame = 0;
  let voxelModePreviewInteraction = null;
  let voxelModePreviewLastTarget = "";
  let voxelModeSliceWheelDelta = 0;
  let voxelModeSliceWheelTimer = 0;
  let voxelModeZoomWheelDelta = 0;
  let voxelModeZoomWheelFrame = 0;
  let voxelModeZoomWheelPoint = null;
  let voxelModeWheelSaveTimer = 0;

  // Preview interaction
  function updateVoxelModePreviewStatus(hit, erase = false) {
    if (!voxelModePreviewStatus) return;
    if (hit?.type === "gizmo") { voxelModePreviewStatus.textContent = `${hit.handle.axis.toUpperCase()} axis selection handle. Drag to move selected voxels.`; return; }
    if (hit?.type === "pose-gizmo") { voxelModePreviewStatus.textContent = `Drag the ${hit.handle.axis.toUpperCase()} ${hit.handle.mode==="move"?"translation":"rotation"} handle.`; return; }
    if (hit?.type === "ik-control") { voxelModePreviewStatus.textContent = "Drag the IK " + hit.handle.kind + " to pose the limb."; return; }
    if (hit?.type === "rig-joint") {
      voxelModePreviewStatus.textContent = voxelModeBoneEdit.active ? `${voxelModeJointLabel(hit.handle.jointId)}. Drag to move this joint.` : voxelModePoseModeActive() ? `${voxelModeJointLabel(hit.handle.jointId)}. Drag to pose the connected bone.` : voxelModel().tool === "bone-select" ? `${voxelModeJointLabel(hit.handle.jointId)}. Click to select the connected bone.` : `${voxelModePartById(hit.handle.partId)?.name || "Joint"}. Click to continue a bone chain from this joint.`;
      return;
    }
    if (hit?.type === "rig-bone") { voxelModePreviewStatus.textContent = voxelModePoseModeActive() ? `${voxelModeBoneById(hit.handle.boneId)?.name || "Bone"}. Drag to pose this bone. Grab moves a root or free bone; connected bones rotate.` : `${voxelModeBoneById(hit.handle.boneId)?.name || "Bone"}. Click to select this bone.`; return; }
    if (voxelModeWeightPaint.active) { const cube = hit?.type === "face" ? hit.face.cube : null; const bone = voxelModeSelectedBone(); const weight = cube && bone ? VoxelWeighting.selectedWeight(voxelModeCubeInfluences(cube, voxelModeCubeCenter(cube)), bone.id) : 0; voxelModePreviewStatus.textContent = cube ? `${bone?.name || "Bone"} influence ${Math.round(weight * 100)}% at X ${cube.x}, Y ${cube.y}, Z ${cube.z}. Left paint; right clear.` : "Hold Shift and drag to orbit the camera."; return; }
    if (voxelModeBindPaint.active) {
      const cube = hit?.type === "face" ? hit.face.cube : null;
      const bone = voxelModeSelectedBone();
      voxelModePreviewStatus.textContent = cube ? `Bind voxel X ${cube.x}, Y ${cube.y}, Z ${cube.z} to ${bone?.name || "the selected bone"}.` : "Hold Shift and drag to orbit the camera.";
      return;
    }
    if (voxelModeBoneDraw.active) {
      const point = voxelModeBonePointFromHit(hit);
      voxelModePreviewStatus.textContent = point ? `Bone point at X ${point.x}, Y ${point.y}, Z ${point.z}.` : "Hold Shift and drag to orbit the camera.";
      return;
    }
    const target = voxelModePreviewTarget(hit, erase);
    if (!target || !voxelModeTargetInBounds(target)) {
      voxelModePreviewStatus.textContent = "Preview background. Drag to orbit the voxel camera.";
      return;
    }
    const cube = voxelModeGetCube(target.x, target.y, target.z);
    voxelModePreviewStatus.textContent = `X ${target.x}, Y ${target.y}, Z ${target.z}${cube ? `, occupied, color ${cube.color}` : ", empty"}.`;
  }
  function voxelModeConnectedRegion(start, matchColor, matchMaterial, matchPartId = "") {
    const map = voxelModeMap();
    const queue = [start];
    const visited = new Set();
    const result = [];
    while (queue.length && result.length < MAX_VOXEL_MODE_CUBES) {
      const point = queue.shift();
      const key = voxelModeKey(point.x, point.y, point.z);
      if (visited.has(key)) continue;
      visited.add(key);
      const cube = map.get(key);
      if (!cube || cube.color !== matchColor || (cube.material || "matte") !== matchMaterial || (matchPartId && cube.partId !== matchPartId)) continue;
      result.push(cube);
      [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]].forEach(offset => queue.push({ x: point.x + offset[0], y: point.y + offset[1], z: point.z + offset[2] }));
    }
    return result;
  }
  function applyVoxelModePreviewEdit(hit, eraseOverride = false) {
    if (voxelModeBoneDraw.active || voxelModeBoneEdit.active || voxelModeBindPaint.active || voxelModeWeightPaint.active) return false;
    const model = voxelModel();
    const erase = eraseOverride || model.tool === "erase";
    const pick = model.tool === "pick" && !eraseOverride;
    const directTools = ["paint", "erase", "pick", "orbit", "surface", "extrude", "replace"];
    if (!directTools.includes(model.tool) && !eraseOverride) return false;
    const hitCube = hit?.type === "face" ? hit.face.cube : null;
    const target = model.tool === "surface" || model.tool === "replace" || pick ? (hitCube ? { x: hitCube.x, y: hitCube.y, z: hitCube.z } : voxelModePreviewTarget(hit, true)) : voxelModePreviewTarget(hit, erase);
    if (!voxelModeTargetInBounds(target)) return false;
    if (pick) {
      const cube = voxelModeGetCube(target.x, target.y, target.z);
      if (!cube) return false;
      color = cube.color;
      model.activeMaterial = cube.material || "matte";
      syncColorInputs(color);
      renderPalette();
      renderVoxelModePalette();
      saveEditorPreferences();
      syncVoxelModeControls();
      setStatus(`Picked ${cube.color} ${model.activeMaterial} from X ${cube.x}, Y ${cube.y}, Z ${cube.z}.`);
      return false;
    }
    const targetKey = `${erase ? "erase" : model.tool}:${target.x},${target.y},${target.z}:${hit?.face?.faceName || "plane"}`;
    if (targetKey === voxelModePreviewLastTarget) return false;
    voxelModePreviewLastTarget = targetKey;
    let changed = false;
    if (erase) changed = voxelModeApplyCoords([target], item => voxelModeDeleteCube(item.x, item.y, item.z));
    else if (model.tool === "surface") changed = voxelModeSetCube(target.x, target.y, target.z, color, model.activeMaterial);
    else if (model.tool === "replace") {
      const cube = voxelModeGetCube(target.x, target.y, target.z);
      if (cube) voxelModeConnectedRegion(target, cube.color, cube.material || "matte", cube.partId).forEach(item => { changed = voxelModeSetCube(item.x, item.y, item.z, color, model.activeMaterial) || changed; });
    } else if (model.tool === "extrude" && hit?.type === "face") {
      const normal = hit.face.editNormal || voxelModeFaceNormal(hit.face.faceName);
      const depth = voxelModeBrushDepth(model);
      for (let step = 1; step <= depth; step++) {
        const center = { x: hitCube.x + normal.x * step, y: hitCube.y + normal.y * step, z: hitCube.z + normal.z * step };
        changed = voxelModeApplyCoords(voxelModePreviewBrushCoords(center), item => voxelModeSetCube(item.x, item.y, item.z, color, model.activeMaterial)) || changed;
      }
    } else changed = voxelModeApplyCoords(voxelModePreviewBrushCoords(target), item => voxelModeSetCube(item.x, item.y, item.z, color, model.activeMaterial));
    if (changed) {
      voxelModePreviewHover = null;
      voxelModeStrokeChanged = true;
      syncVoxelModelFromMap();
      drawVoxelModeSliceChanges();
      syncVoxelModeControls();
      drawVoxelModePreview();
    }
    return changed;
  }
  function beginVoxelModePreviewInteraction(event) {
    if (!voxelModeScreen) return;
    resetVoxelPreviewStabilizePointer();
    const model = voxelModel();
    if (model.turntable === true) { model.turntable = false; model.cameraYaw = voxelModeTurntableAngle; model.cameraPreset = -1; updateVoxelModeTurntableLoop(); drawVoxelModePreview(); }
    const hit = voxelModePreviewHit(event);
    const pan = event.button === 1;
    const explicitOrbit = event.button === 0 && (event.shiftKey || event.altKey || (model.tool === "orbit" && !voxelModePoseModeActive()));
    if (pan || explicitOrbit) {
      event.preventDefault(); model.turntable = false; updateVoxelModeTurntableLoop(); voxelModePreviewHover = null;
      voxelModePreviewInteraction = { mode: pan ? "pan" : "orbit", pointerId: event.pointerId, x: event.clientX, y: event.clientY };
      voxelModePreviewCanvas.classList.toggle("is-orbiting", !pan); voxelModePreviewCanvas.classList.toggle("is-panning", pan); voxelModePreviewCanvas.setPointerCapture?.(event.pointerId); return;
    }
    if (voxelModeBoneDraw.active) {
      if (event.button === 2) { event.preventDefault(); finishVoxelModeBoneChain(false); return; }
      if (event.button !== 0) return;
      event.preventDefault();
      if (!placeVoxelModeBoneJoint(hit)) setStatus("Draw Bones: click the model, active slice plane, or an existing joint. Hold Shift or Alt to orbit.");
      return;
    }
    if (voxelModeBoneEdit.active) {
      if (event.button !== 0) return;
      event.preventDefault();
      if (hit.type === "rig-joint") {
        const boneId = hit.handle.boneIds.includes(voxelModeArmature().activeBoneId) ? voxelModeArmature().activeBoneId : hit.handle.boneIds[0] || "";
        voxelModeSelectArmaturePoint(boneId, hit.handle.jointId); voxelModePreviewInteraction = voxelModeBoneDragInteraction(hit.handle, event);
        if (voxelModePreviewInteraction) voxelModePreviewCanvas.setPointerCapture?.(event.pointerId);
      } else if (hit.type === "rig-bone") { const bone = voxelModeBoneById(hit.handle.boneId); voxelModeSelectArmaturePoint(bone?.id, bone?.tailJointId); saveLocal(); }
      else setStatus("Edit Joints: click a joint or bone. Hold Shift or Alt and drag to orbit.");
      return;
    }
    if (voxelModeWeightPaint.active) {
      if (event.button !== 0 && event.button !== 2) return;
      event.preventDefault(); voxelModePreviewInteraction = { mode: "weight", pointerId: event.pointerId, erase: event.button === 2 }; voxelModeStrokeChanged = false; beginVoxelModeEditHistory(); applyVoxelModeWeightPaint(hit, event.button === 2); voxelModePreviewCanvas.setPointerCapture?.(event.pointerId); return;
    }
    if (voxelModeBindPaint.active) {
      if (event.button !== 0 && event.button !== 2) return;
      event.preventDefault(); voxelModePreviewInteraction = { mode: "bind", pointerId: event.pointerId, erase: event.button === 2 }; voxelModeStrokeChanged = false; beginVoxelModeEditHistory(); applyVoxelModeBindingPaint(hit, event.button === 2); voxelModePreviewCanvas.setPointerCapture?.(event.pointerId); return;
    }
    if (voxelModePoseModeActive()) {
      if (event.button !== 0 || voxelModeAnimationPlaying) return;
      event.preventDefault();
      voxelModePreviewCanvas.focus?.({ preventScroll: true });
      const axis = document.getElementById("voxel-pose-grab-axis")?.value || "view";
      const action = document.getElementById("voxel-pose-drag-action")?.value || "grab";
      const before = PixelBugVoxelPoseHistory.capture(model);
      if (hit.type === "pose-gizmo") {
        const handle=hit.handle;
        const part=voxelModePartById(voxelModeBoneById(handle.boneId)?.partId);
        if (!part || part.locked && !handle.kind) return;
        if (handle.mode==="move") {
          const frame=voxelModePoseDragFrame(handle.world,event,handle.axis);
          voxelModePreviewInteraction=handle.kind ? {...frame,mode:"pose-ik",endBoneId:handle.endBoneId,kind:handle.kind,before} : {...frame,mode:"pose-grab",boneId:handle.boneId,before,initial:{...part.translation},inverseBase:voxelModePoseGrabBase(handle.boneId)};
        } else {
          voxelModePreviewInteraction={mode:"pose-bone",pointerId:event.pointerId,boneId:handle.boneId,axis:handle.axis,before,ring:handle,ringStart:voxelModePreviewPoint(event),initialRotation:{...part.rotation},moved:false};
          if (typeof voxelModeQuickPoseAxisSelect !== "undefined" && voxelModeQuickPoseAxisSelect) voxelModeQuickPoseAxisSelect.value=handle.axis;
        }
      } else if (hit.type === "ik-control") {
        const { endBoneId, kind, world } = hit.handle;
        voxelModePreviewInteraction = { ...voxelModePoseDragFrame(world, event, axis), mode: "pose-ik", endBoneId, kind, before };
        voxelModeSelectPoseControl({endBoneId,kind});
        voxelModeSelectArmaturePoint(endBoneId);
        if (voxelModeQuickPoseBoneSelect) { voxelModeQuickPoseBoneSelect.value=endBoneId; updateVoxelModeQuickPoseControls(); }
      } else if (hit.type === "rig-bone" || hit.type === "rig-joint") {
        const handle = hit.handle;
        const boneId = handle.boneId || handle.boneIds.find(id => !voxelModeBoneById(id)?.parentBoneId) || (handle.boneIds.includes(voxelModeArmature().activeBoneId) ? voxelModeArmature().activeBoneId : handle.boneIds[0]);
        const bone = voxelModeBoneById(boneId);
        if (!bone) return;
        voxelModeSelectPoseControl(null);
        voxelModeSelectArmaturePoint(bone.id, handle.jointId || bone.tailJointId);
        if (voxelModeQuickPoseBoneSelect) voxelModeQuickPoseBoneSelect.value = bone.id;
        updateVoxelModeQuickPoseControls();
        const part = voxelModePartById(bone.partId);
        if (!part || part.locked) { setStatus("Unlock the bone before posing."); return; }
        const parent = voxelModeBoneById(bone.parentBoneId);
        const connected = parent && parent.tailJointId === bone.headJointId;
        const constrained = (model.armature.ikChains || []).some(chain => chain.enabled !== false && [chain.upperBoneId, chain.endBoneId, chain.footBoneId].includes(boneId));
        if (constrained) { setStatus("Drag the IK target or pole to pose this constrained bone."); return; }
        const head = voxelModeBoneJoint(bone.headJointId)?.position;
        const world = voxelModeBoneTransformPoint(head, bone.id, true);
        const point = voxelModePreviewPoint(event), pivot = handle.start || voxelModeProjectedWorldPoint(world);
        if (action === "grab" && !connected) {
          voxelModePreviewInteraction = { ...voxelModePoseDragFrame(world, event, axis), mode: "pose-grab", boneId, before, initial: { ...part.translation }, inverseBase: voxelModePoseGrabBase(boneId) };
        } else {
          const rotateAxis = voxelModeQuickPoseAxis();
          voxelModePreviewInteraction = { mode: "pose-bone", pointerId: event.pointerId, boneId, axis: rotateAxis, before, initial: Number(part.rotation[rotateAxis]) || 0, startAngle: Math.atan2(point.y-pivot.y,point.x-pivot.x), startX: event.clientX, pivot, moved: false };
        }
      } else {
        voxelModePreviewInteraction = { mode: "orbit", pointerId: event.pointerId, x: event.clientX, y: event.clientY };
        voxelModePreviewCanvas.classList.add("is-orbiting");
        voxelModePreviewCanvas.setPointerCapture?.(event.pointerId);
        return;
      }
      prepareVoxelModePosePreview();
      voxelModePoseFastPreview = true;
      voxelModePreviewCanvas.setPointerCapture?.(event.pointerId);
      return;
    }
    if (model.tool === "bone-select" && event.button === 0) {
      event.preventDefault(); const boneId = hit.type === "rig-bone" ? hit.handle.boneId : hit.type === "rig-joint" ? (hit.handle.boneIds.includes(voxelModeArmature().activeBoneId) ? voxelModeArmature().activeBoneId : hit.handle.boneIds[0] || "") : ""; const bone = voxelModeBoneById(boneId);
      if (bone) { voxelModeSelectArmaturePoint(bone.id, hit.type === "rig-joint" ? hit.handle.jointId : bone.tailJointId); activateVoxelModeTab("rig", "bones"); updateVoxelModeQuickPoseControls(); saveLocal(); setStatus(`Selected ${bone.name}.`); } else setStatus("Bone Select: click a bone segment or joint. Hold Shift or Alt and drag to orbit."); return;
    }
    if (event.button === 0 && hit.type === "gizmo") {
      event.preventDefault(); beginVoxelModeEditHistory({ snapshot: true }); const vectorLength = Math.max(1, Math.hypot(hit.handle.vector.x, hit.handle.vector.y));
      voxelModePreviewInteraction = { mode: "gizmo", pointerId: event.pointerId, axis: hit.handle.axis, startX: event.clientX, startY: event.clientY, applied: 0, unitX: hit.handle.vector.x / vectorLength, unitY: hit.handle.vector.y / vectorLength, pixelsPerStep: Math.max(4, vectorLength / Math.max(1, hit.handle.worldLength)) }; voxelModePreviewCanvas.setPointerCapture?.(event.pointerId); return;
    }
    if (event.button === 0 && hit.type === "background") {
      event.preventDefault(); model.turntable = false; updateVoxelModeTurntableLoop(); voxelModePreviewHover = null; voxelModePreviewInteraction = { mode: "orbit", pointerId: event.pointerId, x: event.clientX, y: event.clientY }; voxelModePreviewCanvas.classList.add("is-orbiting"); voxelModePreviewCanvas.setPointerCapture?.(event.pointerId); return;
    }
    if (event.button !== 0 && event.button !== 2) return;
    if (event.button === 0 && !["paint", "erase", "pick", "orbit", "surface", "extrude", "replace"].includes(model.tool)) { setStatus("The selected tool uses the slice editor. Choose Paint, Surface Paint, Extrude, Replace, Erase, or Pick for direct 3D editing."); return; }
    event.preventDefault(); voxelModePreviewInteraction = { mode: "edit", pointerId: event.pointerId, erase: event.button === 2 }; voxelModePreviewLastTarget = ""; voxelModeStrokeChanged = false; beginVoxelModeEditHistory();
    if (voxelModePreviewStabilizedEditActive(event.button === 2)) resetVoxelPreviewStabilizePointer(event);
    applyVoxelModePreviewEdit(hit, event.button === 2); voxelModePreviewCanvas.setPointerCapture?.(event.pointerId);
  }
  function moveVoxelModePreviewInteraction(event) {
    const active = voxelModePreviewInteraction;
    if (active && ["pose-grab", "pose-ik"].includes(active.mode)) {
      event.preventDefault();
      const delta = voxelModePoseDragDelta(active, event);
      if (Math.hypot(delta.x, delta.y, delta.z) < 0.0001 && !active.moved) return;
      if (active.mode === "pose-grab") {
        voxelModePoseGrab(active.boneId, active.initial, active.inverseBase, delta);
        const part=voxelModePartById(voxelModeBoneById(active.boneId)?.partId);
        if (part && typeof voxelModePartMoveXInput!=="undefined") {
          const inputs={x:voxelModePartMoveXInput,y:voxelModePartMoveYInput,z:voxelModePartMoveZInput};
          for (const axis of ["x","y","z"]) if(inputs[axis]) inputs[axis].value=String(Number(part.translation[axis].toFixed(3)));
        }
      }
      else {
        const chain = (voxelModel().armature.ikChains || []).find(item => item.enabled !== false && item.endBoneId === active.endBoneId);
        if (!chain) return;
        chain[active.kind] = Object.fromEntries(["x","y","z"].map(axis => [axis, Math.max(-1000000, Math.min(1000000, active.startPosition[axis] + delta[axis]))]));
        solveVoxelModeSavedIk();
        voxelModeSyncIkTarget(active.endBoneId);
      }
      active.moved = true;
      voxelModePreviewHover = null;
      scheduleVoxelModePreviewDraw({ force: true });
      return;
    }
    if (active?.ring) {
      event.preventDefault();
      const point=voxelModePreviewPoint(event);
      const delta=PixelBugVoxelRigTools.ringAngle(active.ring,active.ringStart,point);
      if (Math.abs(delta)<0.01&&!active.moved) return;
      const rotation=voxelModeRotatePoseRing(active.boneId,active.initialRotation,active.axis,delta);
      if (!rotation) return;
      active.moved=true;
      voxelModePreviewHover=null;
      const inputs={x:voxelModePartRotateXInput,y:voxelModePartRotateYInput,z:voxelModePartRotateZInput};
      for (const axis of ["x","y","z"]) if(inputs[axis]) inputs[axis].value=String(Number(rotation[axis].toFixed(3)));
      if (typeof voxelModeQuickPoseRotationInput!=="undefined" && voxelModeQuickPoseRotationInput) voxelModeQuickPoseRotationInput.value=String(Math.max(-180,Math.min(180,rotation[active.axis])));
      if (typeof voxelModeQuickPoseOutput!=="undefined" && voxelModeQuickPoseOutput) voxelModeQuickPoseOutput.textContent=`${Math.round(rotation[active.axis])}°`;
      scheduleVoxelModePreviewDraw({force:true});
      return;
    }
    const stabilizedEdit = voxelModePreviewInteraction?.mode === "edit" && voxelModePreviewStabilizedEditActive(voxelModePreviewInteraction.erase);
    const hit = stabilizedEdit ? voxelModePreviewHitPoint(stabilizedVoxelPreviewPoint(event)) : voxelModePreviewHit(event);
    voxelModeBoneDraw.hoverPoint = voxelModeBoneDraw.active ? voxelModeBonePointFromHit(hit) : null;
    voxelModePreviewHover = { ...hit, erase: event.buttons === 2 || voxelModePreviewInteraction?.erase === true };
    updateVoxelModePreviewStatus(hit, voxelModePreviewHover.erase);
    if (!voxelModePreviewInteraction) {
      if (!voxelModePoseModeActive()) scheduleVoxelModePreviewDraw({ force: true });
      return;
    }
    event.preventDefault();
    if (voxelModePreviewInteraction.mode === "pose-bone") {
      const bone = voxelModeBoneById(voxelModePreviewInteraction.boneId);
      const part = voxelModePartById(bone?.partId);
      if (!part) return;
      const point = voxelModePreviewPoint(event);
      const currentAngle = Math.atan2(point.y - voxelModePreviewInteraction.pivot.y, point.x - voxelModePreviewInteraction.pivot.x);
      let delta = (currentAngle - voxelModePreviewInteraction.startAngle) * 180 / Math.PI;
      while (delta > 180) delta -= 360;
      while (delta < -180) delta += 360;
      if (Math.hypot(point.x - voxelModePreviewInteraction.pivot.x, point.y - voxelModePreviewInteraction.pivot.y) < 10) delta = (event.clientX - voxelModePreviewInteraction.startX) * 0.6;
      const axisName = voxelModePreviewInteraction.axis;
      const range = bone.rotationLimits?.[axisName];
      const next = Math.max(range?.min ?? -360, Math.min(range?.max ?? 360, voxelModePreviewInteraction.initial + delta));
      if (Math.abs(next - (Number(part.rotation[voxelModePreviewInteraction.axis]) || 0)) > 0.01) {
        part.rotation[voxelModePreviewInteraction.axis] = next;
        voxelModePreviewInteraction.moved = true;
        invalidateVoxelModePosePreview();
        solveVoxelModeSavedIk();
        const axis = voxelModePreviewInteraction.axis;
        const inputByAxis = { x: voxelModePartRotateXInput, y: voxelModePartRotateYInput, z: voxelModePartRotateZInput };
        if (inputByAxis[axis]) inputByAxis[axis].value = String(Number(next.toFixed(3)));
        if (voxelModeQuickPoseRotationInput && voxelModeQuickPosePart()?.id === part.id && voxelModeQuickPoseAxis() === axis) voxelModeQuickPoseRotationInput.value = String(Math.max(-180, Math.min(180, next)));
        if (voxelModeQuickPoseOutput && voxelModeQuickPosePart()?.id === part.id && voxelModeQuickPoseAxis() === axis) voxelModeQuickPoseOutput.textContent = `${Math.round(next)}°`;
        if (voxelModeQuickPoseStatus) voxelModeQuickPoseStatus.textContent = `${part.name} · ${axis.toUpperCase()} ${Math.round(next)}°`;
        scheduleVoxelModePreviewDraw({ force: true });
      }
      return;
    }
    if (voxelModePreviewInteraction.mode === "bone-joint") {
      const next = voxelModeJointDragPosition(voxelModePreviewInteraction, event);
      if (voxelModeSetJointPosition(voxelModePreviewInteraction.jointId, next, { snapMode: "none" })) {
        voxelModePreviewInteraction.moved = true;
        updateVoxelModeJointEditor();
        drawVoxelModePreview();
      }
      return;
    }
    if (voxelModePreviewInteraction.mode === "gizmo") {
      const dx = event.clientX - voxelModePreviewInteraction.startX;
      const dy = event.clientY - voxelModePreviewInteraction.startY;
      const projected = dx * voxelModePreviewInteraction.unitX + dy * voxelModePreviewInteraction.unitY;
      const step = Math.round(projected / voxelModePreviewInteraction.pixelsPerStep);
      const delta = step - voxelModePreviewInteraction.applied;
      if (delta) {
        const movement = voxelModeAxisDelta(voxelModePreviewInteraction.axis, delta);
        if (moveVoxelModeSelection(movement.x, movement.y, movement.z, { record: false, silent: true })) voxelModePreviewInteraction.applied = step;
      }
      return;
    }
    if (voxelModePreviewInteraction.mode === "orbit") {
      voxelModePreviewHover = null;
      const dx = event.clientX - voxelModePreviewInteraction.x;
      const dy = event.clientY - voxelModePreviewInteraction.y;
      voxelModePreviewInteraction.x = event.clientX;
      voxelModePreviewInteraction.y = event.clientY;
      orbitVoxelModeCamera(dx * 0.01, dy * 0.01, false);
      return;
    }
    if (voxelModePreviewInteraction.mode === "pan") {
      voxelModePreviewHover = null;
      const rect = voxelModePreviewCanvas.getBoundingClientRect();
      const scaleX = voxelModePreviewCanvas.width / Math.max(1, rect.width);
      const scaleY = voxelModePreviewCanvas.height / Math.max(1, rect.height);
      const model = voxelModel();
      model.cameraPanX += (event.clientX - voxelModePreviewInteraction.x) * scaleX;
      model.cameraPanY += (event.clientY - voxelModePreviewInteraction.y) * scaleY;
      voxelModePreviewInteraction.x = event.clientX;
      voxelModePreviewInteraction.y = event.clientY;
      model.cameraPreset = -1;
      drawVoxelModePreview();
      return;
    }
    if (voxelModePreviewInteraction.mode === "weight") { applyVoxelModeWeightPaint(hit, voxelModePreviewInteraction.erase); return; }
    if (voxelModePreviewInteraction.mode === "bind") {
      applyVoxelModeBindingPaint(hit, voxelModePreviewInteraction.erase);
      return;
    }
    applyVoxelModePreviewEdit(hit, voxelModePreviewInteraction.erase);
  }
  function endVoxelModePreviewInteraction(event) {
    if (!voxelModePreviewInteraction) { resetVoxelPreviewStabilizePointer(); return; }
    const mode = voxelModePreviewInteraction.mode;
    if (mode === "edit" && voxelModePreviewStabilizedEditActive(voxelModePreviewInteraction.erase) && event.type === "pointerup") {
      applyVoxelModePreviewEdit(voxelModePreviewHitPoint(stabilizedVoxelPreviewPoint(event, true)), voxelModePreviewInteraction.erase);
    }
    if (["pose-bone", "pose-grab", "pose-ik"].includes(mode)) {
      if (event.type === "pointercancel") {
        PixelBugVoxelPoseHistory.restore(voxelModel(), voxelModePreviewInteraction.before);
        invalidateVoxelModePosePreview();
        if (mode === "pose-ik") voxelModeSyncIkTarget(voxelModePreviewInteraction.endBoneId);
        setStatus("Pose drag cancelled.");
      } else if (voxelModePreviewInteraction.moved) {
        pushVoxelModePoseHistory(voxelModePreviewInteraction.before);
        saveLocal();
        setStatus(mode === "pose-ik" ? "Moved IK " + voxelModePreviewInteraction.kind + "." : "Posed " + (voxelModeBoneById(voxelModePreviewInteraction.boneId)?.name || "the selected bone") + ".");
      } else setStatus("Bone pose unchanged.");
    } else if (mode === "bone-joint") {
      if (voxelModePreviewInteraction.moved) {
        pushVoxelModeSnapshotHistory(voxelModePreviewInteraction.before);
        saveLocal();
        setStatus(`Moved ${voxelModeJointLabel(voxelModePreviewInteraction.jointId)}.`);
      } else setStatus("Joint position unchanged.");
    } else if (mode === "edit") {
      const changed = pushVoxelModeDiffHistory();
      syncVoxelModelFromMap();
      if (changed || voxelModeStrokeChanged) {
        saveLocal();
        const toolName = voxelModePreviewInteraction.erase || voxelModel().tool === "erase" ? "Erased" : voxelModel().tool === "extrude" ? "Extruded" : voxelModel().tool === "replace" ? "Replaced" : voxelModel().tool === "surface" ? "Surface painted" : "Painted";
        setStatus(`${toolName} voxels in the 3D view.`);
      }
    } else if (mode === "weight") { const changed = pushVoxelModeDiffHistory(); syncVoxelModelFromMap(); if (changed || voxelModeStrokeChanged) { saveLocal(); setStatus(voxelModePreviewInteraction.erase ? "Cleared painted weights back to automatic influence." : `Painted ${voxelModeSelectedBone()?.name || "the selected bone"} weights.`); }
    } else if (mode === "bind") {
      const changed = pushVoxelModeDiffHistory();
      syncVoxelModelFromMap();
      if (changed || voxelModeStrokeChanged) {
        saveLocal();
        setStatus(voxelModePreviewInteraction.erase ? "Bound painted voxels to Root." : `Bound painted voxels to ${voxelModeSelectedBone()?.name || "the selected bone"}.`);
      }
    } else if (mode === "gizmo") {
      const changed = pushVoxelModeDiffHistory();
      syncVoxelModelFromMap();
      if (changed) saveLocal();
      setStatus(changed ? `Moved the selection along ${voxelModePreviewInteraction.axis.toUpperCase()}.` : "Selection move unchanged.");
    } else {
      saveLocal();
      setStatus(mode === "pan" ? "Voxel camera panned." : "Voxel camera orbited.");
    }
    voxelModePreviewInteraction = null;
    if (["pose-bone", "pose-grab", "pose-ik"].includes(mode)) { voxelModePoseFastPreview = false; clearVoxelModePreviewSchedule(); } resetVoxelPreviewStabilizePointer();
    voxelModePreviewLastTarget = "";
    voxelModeStrokeChanged = false;
    voxelModePreviewCanvas.classList.remove("is-orbiting", "is-panning");
    if (voxelModePreviewCanvas.hasPointerCapture?.(event.pointerId)) voxelModePreviewCanvas.releasePointerCapture(event.pointerId);
    renderVoxelMode();
  }
  function leaveVoxelModePreview() {
    if (voxelModePreviewInteraction) return;
    voxelModePreviewHover = null;
    voxelModeBoneDraw.hoverPoint = null;
    if (!voxelModePoseModeActive()) scheduleVoxelModePreviewDraw({ force: true });
  }
  // Zoom controls
  function setVoxelModeCameraZoom(zoom, persist = true) {
    const model = voxelModel();
    model.cameraZoom = Math.max(0.35, Math.min(Number(zoom) || 1, 5));
    voxelModePreviewHover = null;
    updateVoxelModeViewControls();
    drawVoxelModePreview();
    if (persist) saveLocal();
  }
  function zoomVoxelModeCamera(amount) {
    setVoxelModeCameraZoom((Number(voxelModel().cameraZoom) || 1) * amount);
  }
  function zoomVoxelModeCameraAtPoint(amount, point, persist = true) {
    const model = voxelModel();
    const currentZoom = Math.max(0.35, Math.min(Number(model.cameraZoom) || 1, 5));
    const nextZoom = Math.max(0.35, Math.min(currentZoom * amount, 5));
    if (Math.abs(nextZoom - currentZoom) < 0.0001) return false;
    const { yaw, pitch } = voxelModeCameraAngles(model);
    const bounds = voxelModePreviewCornerBounds(model, yaw, pitch);
    const before = voxelModePreviewTransform(bounds, model);
    const anchor = point || { x: voxelModePreviewCanvas.width / 2, y: voxelModePreviewCanvas.height / 2 };
    const projectedX = (anchor.x - before.x) / Math.max(0.0001, before.scale);
    const projectedY = (anchor.y - before.y) / Math.max(0.0001, before.scale);
    model.cameraZoom = nextZoom;
    const after = voxelModePreviewTransform(bounds, model);
    model.cameraPanX = (Number(model.cameraPanX) || 0) + anchor.x - (after.x + projectedX * after.scale);
    model.cameraPanY = (Number(model.cameraPanY) || 0) + anchor.y - (after.y + projectedY * after.scale);
    const maxPanX = voxelModePreviewCanvas.width * 1.5;
    const maxPanY = voxelModePreviewCanvas.height * 1.5;
    model.cameraPanX = Math.max(-maxPanX, Math.min(model.cameraPanX, maxPanX));
    model.cameraPanY = Math.max(-maxPanY, Math.min(model.cameraPanY, maxPanY));
    voxelModePreviewHover = null;
    updateVoxelModeViewControls();
    drawVoxelModePreview();
    if (persist) saveLocal();
    return true;
  }
  function voxelModeWheelPixels(event) {
    const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? Math.max(320, window.innerHeight || 0) : 1;
    return Number(event.deltaY) * scale;
  }
  function scheduleVoxelModeWheelSave() {
    clearTimeout(voxelModeWheelSaveTimer);
    voxelModeWheelSaveTimer = setTimeout(() => {
      voxelModeWheelSaveTimer = 0;
      saveLocal();
    }, 180);
  }
  function handleVoxelModePreviewWheel(event) {
    if (event.ctrlKey || event.metaKey) return;
    if (Math.abs(Number(event.deltaX) || 0) > Math.abs(Number(event.deltaY) || 0)) return;
    event.preventDefault();
    const delta = voxelModeWheelPixels(event);
    if (!Number.isFinite(delta) || Math.abs(delta) < 0.01) return;
    voxelModeZoomWheelDelta += Math.max(-240, Math.min(delta, 240));
    voxelModeZoomWheelPoint = voxelModePreviewPoint(event);
    if (voxelModeZoomWheelFrame) return;
    voxelModeZoomWheelFrame = requestAnimationFrame(() => {
      voxelModeZoomWheelFrame = 0;
      const queued = Math.max(-240, Math.min(voxelModeZoomWheelDelta, 240));
      voxelModeZoomWheelDelta = 0;
      const point = voxelModeZoomWheelPoint;
      voxelModeZoomWheelPoint = null;
      const factor = Math.exp(-queued * 0.0012);
      if (zoomVoxelModeCameraAtPoint(factor, point, false)) scheduleVoxelModeWheelSave();
    });
  }
  function handleVoxelModeSliceWheel(event) {
    if (event.ctrlKey || event.metaKey) return;
    if (Math.abs(Number(event.deltaX) || 0) > Math.abs(Number(event.deltaY) || 0)) return;
    event.preventDefault();
    const delta = voxelModeWheelPixels(event);
    if (!Number.isFinite(delta) || Math.abs(delta) < 0.01) return;
    if (voxelModeSliceWheelDelta && Math.sign(voxelModeSliceWheelDelta) !== Math.sign(delta)) voxelModeSliceWheelDelta = 0;
    voxelModeSliceWheelDelta += delta;
    clearTimeout(voxelModeSliceWheelTimer);
    voxelModeSliceWheelTimer = setTimeout(() => {
      voxelModeSliceWheelDelta = 0;
      voxelModeSliceWheelTimer = 0;
    }, 180);
    if (Math.abs(voxelModeSliceWheelDelta) < 44) return;
    const direction = voxelModeSliceWheelDelta < 0 ? -1 : 1;
    voxelModeSliceWheelDelta = 0;
    moveVoxelModeSlice(direction);
  }
  function adjustVoxelModeCameraZoom(delta) {
    setVoxelModeCameraZoom((Number(voxelModel().cameraZoom) || 1) + delta);
  }
  function voxelModeCameraShowsModel(model = voxelModel()) {
    if (!voxelModePreviewCanvas?.width || !voxelModePreviewCanvas?.height) return true;
    const { yaw, pitch } = voxelModeCameraAngles(model);
    const bounds = voxelModePreviewCornerBounds(model, yaw, pitch);
    const transform = voxelModePreviewTransform(bounds, model);
    const left = transform.x + bounds.minX * transform.scale;
    const right = transform.x + bounds.maxX * transform.scale;
    const top = transform.y + bounds.minY * transform.scale;
    const bottom = transform.y + bounds.maxY * transform.scale;
    const margin = 24;
    return [left, right, top, bottom].every(Number.isFinite) && right >= -margin && left <= voxelModePreviewCanvas.width + margin && bottom >= -margin && top <= voxelModePreviewCanvas.height + margin;
  }
  function ensureVoxelModeCameraVisible() {
    const model = voxelModel();
    if (voxelModeCameraShowsModel(model)) return false;
    model.cameraZoom = 1;
    model.cameraPanX = 0;
    model.cameraPanY = 0;
    voxelModePreviewHover = null;
    return true;
  }
  function fitVoxelModeCamera() {
    const model = voxelModel();
    model.cameraZoom = 1;
    model.cameraPanX = 0;
    model.cameraPanY = 0;
    voxelModePreviewHover = null;
    updateVoxelModeViewControls();
    drawVoxelModePreview();
    saveLocal();
    setStatus("Voxel preview fitted to the window.");
  }
  function layoutVoxelModeCards() {
    if (!voxelModeLayout || !voxelModeScreen) return;
    const style = getComputedStyle(voxelModeLayout);
    const rowHeight = Math.max(1, parseFloat(style.gridAutoRows) || 8);
    const gap = Math.max(0, parseFloat(style.rowGap) || 10);
    Array.from(voxelModeLayout.children).forEach(card => {
      if (!(card instanceof HTMLElement) || !card.classList.contains("voxel-mode-card")) return;
      card.style.gridRowEnd = "auto";
      const cardStyle = getComputedStyle(card);
      const border = (parseFloat(cardStyle.borderTopWidth) || 0) + (parseFloat(cardStyle.borderBottomWidth) || 0);
      const height = Math.max(card.scrollHeight + border, card.getBoundingClientRect().height);
      card.style.gridRowEnd = `span ${Math.max(1, Math.ceil((height + gap) / (rowHeight + gap)))}`;
    });
  }
  function scheduleVoxelModeCardLayout() {
    cancelAnimationFrame(voxelModeLayoutFrame);
    voxelModeLayoutFrame = requestAnimationFrame(() => {
      voxelModeLayoutFrame = 0;
      layoutVoxelModeCards();
    });
  }
  function renderVoxelMode() {
    if (!voxelModePanel) return;
    syncVoxelModeControls();
    resizeVoxelModeCanvasBuffers();
    drawVoxelModeSlice();
    drawVoxelModePreview();
    scheduleVoxelModeCardLayout();
  }
  function setVoxelModeScreen(enabled) {
    if (enabled) modeWorkflowController.beforeEnter("voxel");
    voxelModeScreen = Boolean(enabled);
    document.body.classList.toggle("voxel-mode", voxelModeScreen);
    syncTouchLayout();
    syncRearrangeAvailability();
    if (voxelModePanel) voxelModePanel.hidden = !voxelModeScreen;
    if (voxelModeBtn) {
      voxelModeBtn.setAttribute("aria-pressed", String(voxelModeScreen));
      voxelModeBtn.textContent = voxelModeScreen ? "Base Mode" : "Voxel Mode";
    }
    if (voxelModeScreen) {
      const frames = Array.isArray(voxelModel().animationFrames) ? voxelModel().animationFrames : [];
      voxelModeAnimationEditingFrame = frames.length ? Math.max(0, Math.min(Math.round(Number(voxelModel().animationActiveFrame) || 0), frames.length - 1)) : -1;
      voxelModeAnimationFrame = Math.max(0, voxelModeAnimationEditingFrame);
      if (voxelModel().turntable) voxelModeTurntableAngle = voxelModeYawAngle({ ...voxelModel(), turntable: false });
      renderVoxelMode();
      if (ensureVoxelModeCameraVisible()) renderVoxelMode();
      requestAnimationFrame(() => { if (voxelModeScreen) renderVoxelMode(); });
      updateVoxelModeTurntableLoop();
      updateVoxelModeAnimationLoop();
      setStatus("Voxel Mode ready.");
    } else {
      if (voxelModeBoneDraw.active) {
        voxelModeBoneDraw.active = false;
        clearVoxelModeBoneDrawAnchor();
        updateVoxelModeBoneControls();
      }
      if (voxelModeBindPaint.active) {
        voxelModeBindPaint.active = false;
        updateVoxelModeBindControls();
      }
      if (voxelModeWeightPaint.active) { voxelModeWeightPaint.active = false; updateVoxelModeWeightControls(); }
      if (voxelModeBoneEdit.active) {
        voxelModeBoneEdit.active = false;
        updateVoxelModeBoneControls();
      }
      voxelModePointerDown = false;
      syncVoxelModeAnimationFrameFromModel();
      syncVoxelModelFromMap();
      voxelModeAnimationPlaying = false;
      updateVoxelModeTurntableLoop();
      updateVoxelModeAnimationLoop();
      setStatus("Base Mode ready.");
    }
  }
  function resetVoxelModeRigInteractionState() {
    const pointerId = voxelModePreviewInteraction?.pointerId;
    if (pointerId != null && voxelModePreviewCanvas?.hasPointerCapture?.(pointerId)) voxelModePreviewCanvas.releasePointerCapture(pointerId);
    voxelModePoseFastPreview = false; voxelModePreviewInteraction = voxelModePreviewHover = voxelModeStrokeBefore = voxelModeSnapshotBefore = null; voxelModePreviewLastTarget = "";
    Object.assign(voxelModeBoneDraw, { active: false, currentPartId: "", startPoint: null, startJointId: "", hoverPoint: null }); voxelModeBoneEdit.active = voxelModeBindPaint.active = voxelModeWeightPaint.active = false;
    voxelModePointerDown = voxelModeStrokeChanged = false; resetVoxelPreviewStabilizePointer();
    voxelModePreviewCanvas?.classList.remove("is-drawing-bones", "is-editing-bones", "is-binding-voxels", "is-weighting-voxels", "is-orbiting", "is-panning"); voxelModeStage?.classList.remove("is-drawing-bones", "is-editing-bones", "is-binding-voxels", "is-weighting-voxels");
  }
  function resizeVoxelModeModel() {
    const old = voxelModel();
    const width = voxelClampDimension(voxelModeWidthInput?.value, old.width);
    const height = voxelClampDimension(voxelModeHeightInput?.value, old.height);
    const depth = voxelClampDepth(voxelModeDepthInput?.value, old.depth);
    syncVoxelModelFromMap();
    const before = cloneVoxelModeModel();
    state.voxelModel = normalizeVoxelModel({ ...old, width, height, depth, cubes: old.cubes.filter(cube => cube.x < width && cube.y < height && cube.z < depth) });
    alignVoxelModeViewsToOrigin(state.voxelModel);
    voxelModeSelectionBox = null;
    voxelModeSelectionKeys = null;
    voxelModeSelectionDrag = null;
    voxelModeShapeDrag = null;
    voxelModeCubeMap = null;
    invalidateVoxelModePreviewBlocks();
    pushVoxelModeSnapshotHistory(before);
    renderVoxelMode();
    saveLocal();
    setStatus(`Voxel model resized to ${width} × ${height} × ${depth}.`);
  }
  function clearVoxelModeModel() {
    syncVoxelModelFromMap();
    const before = cloneVoxelModeModel();
    state.voxelModel.cubes = [];
    voxelModeSelectionBox = null;
    voxelModeSelectionKeys = null;
    voxelModeSelectionDrag = null;
    voxelModeShapeDrag = null;
    voxelModeCubeMap = null;
    invalidateVoxelModePreviewBlocks();
    pushVoxelModeSnapshotHistory(before);
    renderVoxelMode();
    saveLocal();
    setStatus("Voxel model cleared.");
  }
  function expandVoxelModeToOpenImportBounds() {
    const model = voxelModel();
    const bounds = voxelPreviewGridBounds();
    const width = voxelClampDimension(Math.max(model.width, bounds.width), model.width);
    const height = voxelClampDimension(Math.max(model.height, bounds.height), model.height);
    const depth = voxelClampDepth(Math.max(model.depth, bounds.depth), model.depth);
    if (width === model.width && height === model.height && depth === model.depth) return false;
    syncVoxelModelFromMap();
    const before = cloneVoxelModeModel();
    state.voxelModel = normalizeVoxelModel({ ...model, width, height, depth, openImportBounds: true });
    voxelModeSelectionBox = null;
    voxelModeSelectionKeys = null;
    voxelModeSelectionDrag = null;
    voxelModeShapeDrag = null;
    voxelModeCubeMap = null;
    invalidateVoxelModePreviewBlocks();
    pushVoxelModeSnapshotHistory(before);
    renderVoxelMode();
    saveLocal();
    return true;
  }
  function clearActiveVoxelSliceFromMap() {
    const model = voxelModel();
    const map = voxelModeMap();
    let removed = 0;
    Array.from(map.values()).forEach(cube => {
      if ((model.activePlane === "xy" && cube.z === model.activeSlice) || (model.activePlane === "xz" && cube.y === model.activeSlice) || (model.activePlane === "yz" && cube.x === model.activeSlice)) {
        voxelModeDeleteCube(cube.x, cube.y, cube.z);
        removed++;
      }
    });
    return removed;
  }
  function importActiveFrameToVoxelSlice() {
    const model = voxelModel();
    const pixels = flattenedPixels(frame());
    const { cols, rows } = voxelModePlaneSize(model.activePlane);
    syncVoxelModelFromMap();
    const before = cloneVoxelModeModel();
    clearActiveVoxelSliceFromMap();
    let painted = 0;
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
      const srcX = Math.min(projectWidth() - 1, Math.floor(col * projectWidth() / cols));
      const srcY = Math.min(projectHeight() - 1, Math.floor(row * projectHeight() / rows));
      const px = pixels[srcY]?.[srcX];
      if (!px) continue;
      const coord = voxelModeCoordFromCell(col, row);
      if (voxelModeSetCube(coord.x, coord.y, coord.z, px)) painted++;
    }
    syncVoxelModelFromMap();
    pushVoxelModeSnapshotHistory(before);
    renderVoxelMode();
    saveLocal();
    setStatus(`Imported active frame into ${model.activePlane.toUpperCase()} ${voxelModeSliceLabel()} (${painted} voxels).`);
  }
  function exportVoxelSliceToFrame() {
    const model = voxelModel();
    const { cols, rows } = voxelModePlaneSize(model.activePlane);
    const next = newLayer(projectWidth(), `Voxel ${model.activePlane.toUpperCase()} ${model.activeSlice}`, projectHeight());
    for (let y = 0; y < projectHeight(); y++) for (let x = 0; x < projectWidth(); x++) {
      const col = Math.min(cols - 1, Math.floor(x * cols / projectWidth()));
      const row = Math.min(rows - 1, Math.floor(y * rows / projectHeight()));
      const coord = voxelModeCoordFromCell(col, row);
      const cube = voxelModeGetCube(coord.x, coord.y, coord.z);
      if (cube?.color) next.pixels[y][x] = cube.color;
    }
    pushHistory();
    state.frames.splice(state.activeFrame + 1, 0, { duration: Number(frameDurationInput.value) || 120, layers: [next] });
    state.activeFrame += 1;
    state.activeLayer = 0;
    clampActive();
    syncControls();
    renderAll();
    setStatus("Voxel slice exported to a new 2D frame.");
  }
  function importTerrainStudioToVoxelMode(cubes,dims){return window.PixelBugTerrainVoxelImport.run(cubes,dims,{toVoxelMode:window.PixelBugTerrainBridge.toVoxelMode,projectWidth,projectHeight,clampWidth:voxelClampDimension,clampDepth:voxelClampDepth,maxCubes:MAX_VOXEL_MODE_CUBES,historyLimit:VOXEL_MODE_SNAPSHOT_CUBE_LIMIT,getModel:voxelModel,getCount:()=>voxelModeMap().size,confirm:text=>window.confirm(text),snapshot:canUndo=>{resetVoxelModeRigInteractionState();if(canUndo)syncVoxelModelFromMap();return canUndo?cloneVoxelModeModel():null;},defaultModel:defaultVoxelModel,defaultOrigin:defaultVoxelOrigin,defaultViews:defaultVoxelViewCanvases,defaultParts:defaultVoxelParts,defaultArmature:normalizeVoxelArmature,normalizeModel:normalizeVoxelModel,storeModel:model=>{state.voxelModel=model;voxelModeCubeMap=voxelModeCountCache=voxelModeDraftSampleCache=voxelModeSelectionBox=voxelModeSelectionKeys=voxelModeSelectionDrag=null;},finish:before=>{invalidateVoxelModePreviewBlocks();if(before)pushVoxelModeSnapshotHistory(before);else clearVoxelModeHistory();},enter:()=>setVoxelModeScreen(true)});}
  function importVoxelPreviewToVoxelMode() {
    const previousModel = voxelModel();
    const openImportBounds = previousModel.openImportBounds === true;
    const previewBounds = voxelPreviewGridBounds();
    const importInfo = VoxelFeatures?.previewImportInfo?.(projectWidth(), projectHeight(), voxelPreviewExpansionEstimate(), VOXEL_MODE_IMPORT_CUBE_BUDGET, MAX_VOXEL_MODE_CUBES);
    if (importInfo?.step > 1 && !window.confirm(`High-resolution Voxel import warning\n\nThis ${projectWidth()} × ${projectHeight()} Base canvas can create up to ${importInfo.fullPotential.toLocaleString()} voxels with the current depth settings and may cause severe lag. Import Preview will use an adaptive ${previewBounds.width} × ${previewBounds.height} grid instead, up to about ${importInfo.previewPotential.toLocaleString()} voxels. Fine details smaller than roughly ${importInfo.step} × ${importInfo.step} source pixels may be simplified.\n\nContinue?`)) return setStatus("Voxel preview import canceled.");
    const previewCubes = voxelPixels({ merge: false, fresh: true }).filter(cube => cube?.color && isHexColor(cube.color));
    if (!previewCubes.length) return setStatus("No visible pixels found in the current Base Mode voxel preview.");
    const width = voxelClampDimension(previewBounds.width, projectWidth());
    const height = voxelClampDimension(previewBounds.height, projectHeight());
    const requestedDepth = Math.max(previewBounds.depth, openImportBounds ? previousModel.depth : 4);
    const depth = voxelClampDepth(requestedDepth, previewBounds.depth);
    const regions = [];
    let clipped = 0;
    let availableTotal = 0;
    previewCubes.forEach(cube => {
      const w = Math.max(1, Math.round(Number(cube.w) || 1));
      const h = Math.max(1, Math.round(Number(cube.h) || 1));
      const d = Math.max(1, Math.round(Number(cube.depth) || 1));
      const startX = Math.max(0, Math.round(Number(cube.x) || 0));
      const startY = Math.max(0, Math.round(Number(cube.y) || 0));
      const startZ = Math.max(0, Math.round(Number(cube.z) || 0));
      const endX = Math.min(startX + w, width);
      const endY = Math.min(startY + h, height);
      const endZ = Math.min(startZ + d, depth);
      const available = Math.max(0, endX - startX) * Math.max(0, endY - startY) * Math.max(0, endZ - startZ);
      clipped += Math.max(0, w * h * d - available);
      if (!available) return;
      availableTotal += available;
      regions.push({ startX, startY, startZ, endX, endY, endZ, color: cube.color.toLowerCase() });
    });
    const targetCount = Math.min(availableTotal, MAX_VOXEL_MODE_CUBES);
    clipped += Math.max(0, availableTotal - targetCount);
    if (!targetCount) return setStatus("No voxels could be imported within the Voxel Mode model limits.");
    const previousCubeCount = voxelModeMap().size;
    const keepImportHistory = previousCubeCount <= VOXEL_MODE_SNAPSHOT_CUBE_LIMIT && targetCount <= VOXEL_MODE_SNAPSHOT_CUBE_LIMIT;
    resetVoxelModeRigInteractionState();
    if (keepImportHistory) syncVoxelModelFromMap();
    const before = keepImportHistory ? cloneVoxelModeModel() : null;
    const origin = defaultVoxelOrigin(width, height, depth);
    const viewCanvases = defaultVoxelViewCanvases(width, height, depth, origin);
    const parts = defaultVoxelParts(width, height, depth, origin);
    const armature = normalizeVoxelArmature({}, parts, width, height, depth, "part-root");
    const rootBoneId = armature.bones[0]?.id || "";
    const cubes = [];
    const cubeMap = new Map();
    const draftSamples = new Map();
    const sliceCounts = { xy: new Map(), xz: new Map(), yz: new Map() };
    const draftStride = targetCount > VOXEL_MODE_DRAFT_CUBE_LIMIT ? Math.max(1, Math.ceil(targetCount / VOXEL_MODE_DRAFT_DOT_LIMIT)) : 0;
    let generated = 0;
    importLoop: for (const region of regions) {
      for (let z = region.startZ; z < region.endZ; z++) for (let y = region.startY; y < region.endY; y++) for (let x = region.startX; x < region.endX; x++) {
        if (generated >= targetCount) break importLoop;
        const key = voxelModeKey(x, y, z);
        if (cubeMap.has(key)) continue;
        const item = { x, y, z, color: region.color, material: "matte", partId: "part-root", boneId: rootBoneId };
        cubes.push(item);
        cubeMap.set(key, item);
        if (draftStride && generated % draftStride === 0) draftSamples.set(key, item);
        sliceCounts.xy.set(z, (sliceCounts.xy.get(z) || 0) + 1);
        sliceCounts.xz.set(y, (sliceCounts.xz.get(y) || 0) + 1);
        sliceCounts.yz.set(x, (sliceCounts.yz.get(x) || 0) + 1);
        generated++;
      }
    }
    state.voxelModel = {
      ...normalizeVoxelModel({
        ...previousModel,
        width,
        height,
        depth,
        origin,
        viewCanvases,
        activePlane: viewCanvases[0].plane,
        activeSlice: viewCanvases[0].slice,
        activeViewCanvas: 0,
        cameraZoom: 1,
        cameraPanX: 0,
        cameraPanY: 0,
        turntable: false,
        openImportBounds,
        parts,
        activePartId: "part-root",
        armature,
        cubes: []
      }),
      cubes
    };
    voxelModeSelectionBox = null;
    voxelModeSelectionKeys = null;
    voxelModeSelectionDrag = null;
    voxelModeCubeMap = cubeMap;
    invalidateVoxelModePreviewBlocks();
    if (draftStride) voxelModeDraftSampleCache = draftSamples;
    voxelModeCountCache = {
      partCounts: new Map([["part-root", generated]]),
      boneCounts: new Map([[rootBoneId, generated]]),
      sliceCounts
    };
    if (before) pushVoxelModeSnapshotHistory(before);
    else clearVoxelModeHistory();
    renderVoxelMode();
    saveLocal();
    const clipText = clipped ? ` ${clipped} voxel${clipped === 1 ? " was" : "s were"} clipped by the depth or model cube limit.` : "";
    const sourceText = voxelPreviewStep() > 1 ? `adaptive ${width} × ${height} Base Mode voxel preview` : `${width} × ${height} Base Mode voxel preview`;
    setStatus(`Imported the ${sourceText} into a ${width} × ${height} × ${depth} Voxel Mode model (${generated} voxels).${clipText}`);
  }
  function voxelModeFrameCubesFromPreview(sourceFrame) {
    const model = voxelModel();
    const origin = normalizeVoxelOrigin(model.origin, model.width, model.height, model.depth);
    const previewCubes = voxelPixelsForFrame(sourceFrame).filter(cube => cube?.color && isHexColor(cube.color));
    const rawExpanded = new Map();
    let minX = Infinity;
    let minY = Infinity;
    let minZ = Infinity;
    let maxX = 1;
    let maxY = 1;
    let maxZ = 1;
    previewCubes.forEach(cube => {
      const w = Math.max(1, Math.round(Number(cube.w) || 1));
      const h = Math.max(1, Math.round(Number(cube.h) || 1));
      const d = Math.max(1, Math.round(Number(cube.depth) || 1));
      const startX = Math.max(0, Math.round(Number(cube.x) || 0));
      const startY = Math.max(0, Math.round(Number(cube.y) || 0));
      const startZ = Math.max(0, Math.round(Number(cube.z) || 0));
      const cubeColor = cube.color.toLowerCase();
      for (let z = startZ; z < startZ + d; z++) for (let y = startY; y < startY + h; y++) for (let x = startX; x < startX + w; x++) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        minZ = Math.min(minZ, z);
        maxX = Math.max(maxX, x + 1);
        maxY = Math.max(maxY, y + 1);
        maxZ = Math.max(maxZ, z + 1);
        rawExpanded.set(voxelModeKey(x, y, z), { x, y, z, color: cubeColor });
      }
    });
    if (!rawExpanded.size) return [];
    const sourceOrigin = { x: Math.round((minX + maxX - 1) / 2), y: Math.round((minY + maxY - 1) / 2), z: Math.round((minZ + maxZ - 1) / 2) };
    const shift = { x: origin.x - sourceOrigin.x, y: origin.y - sourceOrigin.y, z: origin.z - sourceOrigin.z };
    const shifted = new Map();
    rawExpanded.forEach(cube => {
      const x = cube.x + shift.x;
      const y = cube.y + shift.y;
      const z = cube.z + shift.z;
      if (x < 0 || y < 0 || z < 0 || x >= model.width || y >= model.height || z >= model.depth) return;
      shifted.set(voxelModeKey(x, y, z), { x, y, z, color: cube.color, material: "matte", partId: "part-root" });
    });
    return Array.from(shifted.values()).sort((a, b) => a.z - b.z || a.y - b.y || a.x - b.x);
  }

  return {
    beginVoxelModePreviewInteraction, moveVoxelModePreviewInteraction, endVoxelModePreviewInteraction,
    leaveVoxelModePreview, setVoxelModeCameraZoom, zoomVoxelModeCamera, handleVoxelModePreviewWheel,
    handleVoxelModeSliceWheel, adjustVoxelModeCameraZoom, ensureVoxelModeCameraVisible, fitVoxelModeCamera,
    scheduleVoxelModeCardLayout, renderVoxelMode, setVoxelModeScreen, resizeVoxelModeModel, clearVoxelModeModel,
    expandVoxelModeToOpenImportBounds, importActiveFrameToVoxelSlice, exportVoxelSliceToFrame,
    importTerrainStudioToVoxelMode, importVoxelPreviewToVoxelMode, voxelModeFrameCubesFromPreview
  };
})();
