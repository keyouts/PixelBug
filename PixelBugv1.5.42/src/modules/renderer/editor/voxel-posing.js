const {
  prepareVoxelModePosePreview, matchVoxelModeIkToPose, voxelModeReadPartFields, beginVoxelModePoseInput, previewVoxelModePartPose,
  commitVoxelModePartPose, renderVoxelModePartControls, addVoxelModePart, assignVoxelModeSelectionToPart,
  selectVoxelModePartVoxels, duplicateVoxelModePart, toggleVoxelModeSoloPart, deleteVoxelModePart,
  setVoxelModePartPivotFromSelection, resetVoxelModePartPose, resetVoxelModeQuickPose, voxelModeQuickPoseAxis,
  voxelModeQuickPosePart, updateVoxelModeQuickPoseControls, selectVoxelModeQuickPoseBone,
  beginVoxelModeQuickPose, previewVoxelModeQuickPose, commitVoxelModeQuickPose, stepVoxelModeQuickPose,
  voxelModePartTransformPoint, voxelModeMatrixIdentity, voxelModeMatrixMultiply, voxelModeMatrixTranslation,
  voxelModeMatrixScale, voxelModeMatrixRotation, voxelModeMatrixInverse, voxelModeBoneRestMatrix,
  voxelModeBonePoseMatrix, invalidateVoxelModeBoneMatrices, invalidateVoxelModePosePreview,
  voxelModeBoneTransformPoint, voxelModePointInfluences, voxelModeCubeInfluences, voxelModeCubeTransformPoint,
  voxelModeCubeTransformNormal, voxelModeBoneMatrices, updateVoxelModeIkControls, bindVoxelModeIkControls, solveVoxelModeSavedIk, voxelModePoseGrabBase, voxelModePoseGrab, voxelModeSyncIkTarget, mirrorVoxelModeBranch, flipVoxelModePose, voxelModePoseGizmoSelection, voxelModeSelectPoseControl, voxelModeRotatePoseRing, voxelModeConstrainRotation, invalidateVoxelModeSharedWeights
} = (() => {
  // Module state
  let voxelModeQuickPoseBefore = null;
  let voxelModeLimitSelection = null;
  let voxelModeIkModel = null;
  let voxelModeIkTip = "";
  let voxelModePoseControl = null;
  let voxelModeBoneMatrixCache = { signature: "", rest: new Map(), pose: new Map(), skin: new Map() };
  let voxelModeBoneMatrixRevision = 0;
  let voxelModeBoneWeightRevision = 0;
  let voxelModeSharedWeightCache = null, voxelModeBlendedPointCache = new WeakMap();
  let voxelModeBoneWeightCache = { revision: -1, values: new Map() };
  let voxelModeBoneWeightProfileCache = { revision: -1, entries: [], related: new Map() };
  // Joint controls
  const voxelLimitIds = {
    x: ["voxel-limit-x","voxel-limit-x-min","voxel-limit-x-max"],
    y: ["voxel-limit-y","voxel-limit-y-min","voxel-limit-y-max"],
    z: ["voxel-limit-z","voxel-limit-z-min","voxel-limit-z-max"]
  };
  const voxelLimitFields = axis => voxelLimitIds[axis].map(id => document.getElementById(id));
  function voxelModeConstrainRotation(part) {
    const bone = voxelModel().armature?.bones?.find(item => item.partId === part.id);
    if (bone?.rotationLimits) part.rotation = PixelBugVoxelInverseKinematics.clampRotation(part.rotation, bone.rotationLimits);
    return part.rotation;
  }
  function voxelModeJointLimitControls(force = false) {
    const status = document.getElementById("voxel-limit-status");
    if (!status) return;
    const bone = voxelModeBoneById(voxelModeQuickPoseBoneSelect?.value), model = voxelModel();
    const signature = JSON.stringify([bone?.id, bone?.rotationLimits]);
    if (!force && voxelModeLimitSelection?.model === model && voxelModeLimitSelection.signature === signature) return;
    voxelModeLimitSelection = { model, signature };
    for (const axis of ["x","y","z"]) {
      const range = bone?.rotationLimits?.[axis];
      const [check, minimum, maximum] = voxelLimitFields(axis);
      check.checked = Boolean(range); check.disabled = !bone;
      for (const bound of ["min","max"]) {
        const field = bound === "min" ? minimum : maximum;
        field.value = range?.[bound] ?? (bound === "min" ? -180 : 180);
        field.disabled = !bone;
      }
    }
    document.getElementById("voxel-limit-save").disabled = !bone;
    document.getElementById("voxel-limit-clear").disabled = !bone;
    status.textContent = bone ? bone.name + (bone.rotationLimits ? " · Limits set" : " · Unrestricted") : "Select a bone.";
  }
  function voxelModeSaveJointLimits(clear = false) {
    const status = document.getElementById("voxel-limit-status");
    const bone = voxelModeBoneById(voxelModeQuickPoseBoneSelect?.value);
    if (!bone || voxelModeAnimationPlaying) return;
    const limits = {};
    if (!clear) for (const axis of ["x","y","z"]) {
      const [check, minimum, maximum] = voxelLimitFields(axis);
      if (!check.checked) continue;
      const min = minimum.valueAsNumber, max = maximum.valueAsNumber;
      if (!Number.isFinite(min) || !Number.isFinite(max) || min < -180 || max > 180 || min > max) {
        status.textContent = "Enter a valid "+axis.toUpperCase()+" range between −180° and 180°.";
        return;
      }
      limits[axis] = { min, max };
    }
    const before = cloneVoxelModeModel();
    if (Object.keys(limits).length) bone.rotationLimits = limits;
    else delete bone.rotationLimits;
    const part = voxelModePartById(bone.partId);
    if (part) voxelModeConstrainRotation(part);
    invalidateVoxelModePosePreview();
    solveVoxelModeSavedIk();
    pushVoxelModeSnapshotHistory(before);
    voxelModeJointLimitControls(true);
    renderVoxelModePartControls();
    drawVoxelModeSlice(); drawVoxelModePreview(); saveLocal();
    setStatus(clear ? "Cleared joint limits." : "Saved joint limits.");
  }
  // Pose controls
  function prepareVoxelModePosePreview() {
    const model = voxelModel();
    if (voxelModeBoneDraw.active) finishVoxelModeBoneChain(true);
    voxelModeBoneEdit.active = false;
    voxelModeBindPaint.active = false;
    voxelModeWeightPaint.active = false;
    model.rigVisible = true;
    model.rigPreview = true;
    if (voxelModeRigShowInput) voxelModeRigShowInput.checked = true;
    if (voxelModeRigPreviewInput) voxelModeRigPreviewInput.checked = true;
    updateVoxelModeBoneControls();
  }
  function voxelModeApplyPartFields(includeDetails = true) {
    const part = voxelModeSelectedPart();
    if (!part) return null;
    if (includeDetails) {
      part.name = voxelModeCleanPartName(voxelModePartNameInput?.value, part.name);
      const parentId = voxelModeCleanPartId(voxelModePartParentSelect?.value);
      part.parentId = parentId && parentId !== part.id && !voxelModePartDescendants(part.id).includes(parentId) ? parentId : "";
      part.visible = voxelModePartVisibleInput?.checked !== false;
      part.locked = voxelModePartLockedInput?.checked === true;
      part.opacity = Math.max(0.1, Math.min((Number(voxelModePartOpacityInput?.value) || 100) / 100, 1));
      part.pivot = voxelModeVector({ x: voxelModePartPivotXInput?.value, y: voxelModePartPivotYInput?.value, z: voxelModePartPivotZInput?.value }, part.pivot, 0, Math.max(voxelModel().width, voxelModel().height, voxelModel().depth));
    }
    part.translation = voxelModeVector({ x: voxelModePartMoveXInput?.value, y: voxelModePartMoveYInput?.value, z: voxelModePartMoveZInput?.value }, part.translation, -96, 96);
    part.rotation = voxelModeVector({ x: voxelModePartRotateXInput?.value, y: voxelModePartRotateYInput?.value, z: voxelModePartRotateZInput?.value }, part.rotation, -360, 360);
    voxelModeConstrainRotation(part);
    part.scale = voxelModeVector({ x: voxelModePartScaleXInput?.value, y: voxelModePartScaleYInput?.value, z: voxelModePartScaleZInput?.value }, part.scale, 0.1, 8);
    const model = voxelModel();
    if (includeDetails) model.rigVisible = voxelModeRigShowInput?.checked !== false;
    model.rigPreview = includeDetails ? voxelModeRigPreviewInput?.checked !== false : true;
    if (includeDetails) {
      model.armature = normalizeVoxelArmature(model.armature, voxelModeParts(), model.width, model.height, model.depth, model.activePartId);
      invalidateVoxelModePreviewBlocks();
    } else invalidateVoxelModePosePreview();
    solveVoxelModeSavedIk();
    return part;
  }
  function voxelModeReadPartFields() {
    const before = cloneVoxelModeModel();
    if (!voxelModeApplyPartFields(true)) return;
    pushVoxelModeSnapshotHistory(before);
    renderVoxelModePartControls();
    drawVoxelModeSlice();
    drawVoxelModePreview();
    saveLocal();
  }
  function beginVoxelModePoseInput() {
    if (!voxelModePoseInputBefore) voxelModePoseInputBefore = PixelBugVoxelPoseHistory.capture(voxelModel());
  }
  function previewVoxelModePartPose() {
    beginVoxelModePoseInput();
    prepareVoxelModePosePreview();
    if (!voxelModeApplyPartFields(false)) return;
    const part = voxelModeSelectedPart();
    const axis = voxelModeQuickPoseAxis();
    if (voxelModeQuickPosePart()?.id === part?.id) {
      const angle = Number(part.rotation?.[axis]) || 0;
      if (voxelModeQuickPoseRotationInput) voxelModeQuickPoseRotationInput.value = String(Math.max(-180, Math.min(180, angle)));
      if (voxelModeQuickPoseOutput) voxelModeQuickPoseOutput.textContent = `${Math.round(angle)}°`;
    }
    voxelModePoseFastPreview = true; scheduleVoxelModePreviewDraw({ force: true });
  }
  function commitVoxelModePartPose() {
    const before = voxelModePoseInputBefore || PixelBugVoxelPoseHistory.capture(voxelModel());
    voxelModePoseInputBefore = null;
    prepareVoxelModePosePreview();
    if (!voxelModeApplyPartFields(false)) { voxelModePoseFastPreview = false; return; }
    voxelModePoseFastPreview = false; clearVoxelModePreviewSchedule(); pushVoxelModePoseHistory(before);
    renderVoxelModePartControls();
    drawVoxelModeSlice();
    drawVoxelModePreview();
    saveLocal();
    setStatus(`Updated the ${voxelModeSelectedPart().name} pose.`);
  }
  function renderVoxelModePartControls() {
    if (!voxelModePartList) return;
    const model = voxelModel();
    const parts = voxelModeParts();
    voxelModeArmature();
    const active = voxelModeSelectedPart();
    PixelBugListboxAccess.reset(voxelModePartList);
    parts.forEach((part, index) => {
      const button = document.createElement("button");
      const count = voxelModePartCubeCount(part.id);
      button.type = "button";
      button.className = `voxel-part-item${part.id === active.id ? " active" : ""}`;
      button.dataset.partId = part.id;
      button.setAttribute("aria-label", `${part.name}, ${count} voxel${count === 1 ? "" : "s"}${part.visible === false ? ", hidden" : ""}${part.locked ? ", locked" : ""}`);
      button.innerHTML = `<span>${escapeHtml(part.name)}</span><small>${count} voxels${part.parentId ? ` · child of ${escapeHtml(voxelModePartById(part.parentId)?.name || "part")}` : ""}</small>`;
      button.onclick = () => { model.activePartId = part.id; voxelModeArmature().activeBoneId = voxelModeBoneByPartId(part.id)?.id || voxelModeArmature().activeBoneId; renderVoxelModePartControls(); drawVoxelModeSlice(); drawVoxelModePreview(); saveLocal(); };
      PixelBugListboxAccess.append(voxelModePartList, button, `voxel-part-option-${index}`, part.id === active.id);
    });
    if (voxelModeRigInfo) voxelModeRigInfo.textContent = `${parts.length} rig part${parts.length === 1 ? "" : "s"} · ${voxelModeMap().size} voxels`;
    if (voxelModePartNameInput) voxelModePartNameInput.value = active.name;
    if (voxelModePartParentSelect) {
      voxelModePartParentSelect.innerHTML = '<option value="">None</option>';
      const blocked = new Set([active.id, ...voxelModePartDescendants(active.id)]);
      parts.forEach(part => {
        if (blocked.has(part.id)) return;
        const option = document.createElement("option");
        option.value = part.id;
        option.textContent = part.name;
        voxelModePartParentSelect.appendChild(option);
      });
      voxelModePartParentSelect.value = active.parentId || "";
    }
    if (voxelModePartVisibleInput) voxelModePartVisibleInput.checked = active.visible !== false;
    if (voxelModePartLockedInput) voxelModePartLockedInput.checked = active.locked === true;
    if (voxelModePartOpacityInput) voxelModePartOpacityInput.value = String(Math.round((Number(active.opacity) || 1) * 100));
    if (voxelModePartOpacityOutput) voxelModePartOpacityOutput.textContent = `${Math.round((Number(active.opacity) || 1) * 100)}%`;
    if (voxelModeRigShowInput) voxelModeRigShowInput.checked = model.rigVisible !== false;
    if (voxelModeRigPreviewInput) voxelModeRigPreviewInput.checked = model.rigPreview !== false;
    if (voxelModeDeformationSelect) voxelModeDeformationSelect.value = model.deformationMode === "rigid" ? "rigid" : "smooth";
    [[voxelModePartPivotXInput, active.pivot.x],[voxelModePartPivotYInput, active.pivot.y],[voxelModePartPivotZInput, active.pivot.z],[voxelModePartMoveXInput, active.translation.x],[voxelModePartMoveYInput, active.translation.y],[voxelModePartMoveZInput, active.translation.z],[voxelModePartRotateXInput, active.rotation.x],[voxelModePartRotateYInput, active.rotation.y],[voxelModePartRotateZInput, active.rotation.z],[voxelModePartScaleXInput, active.scale.x],[voxelModePartScaleYInput, active.scale.y],[voxelModePartScaleZInput, active.scale.z]].forEach(([input, value]) => { if (input) input.value = String(Number(value.toFixed?.(3) ?? value)); });
    const root = active === parts[0];
    if (voxelModePartDeleteBtn) voxelModePartDeleteBtn.disabled = root;
    if (voxelModePartDuplicateBtn) voxelModePartDuplicateBtn.disabled = !voxelModePartCubeCount(active.id);
    if (voxelModePartSoloBtn) {
      const solo = model.soloPartId === active.id;
      voxelModePartSoloBtn.classList.toggle("active", solo);
      voxelModePartSoloBtn.setAttribute("aria-pressed", String(solo));
      voxelModePartSoloBtn.textContent = solo ? "Show All" : "Solo";
    }
    if (voxelModePartFromSelectionBtn) voxelModePartFromSelectionBtn.disabled = !voxelModeSelectionCount();
    if (voxelModePartAssignBtn) voxelModePartAssignBtn.disabled = !voxelModeSelectionCount();
    if (voxelModePartPivotSelectionBtn) voxelModePartPivotSelectionBtn.disabled = !voxelModeSelectionCount();
    if (voxelModePartSelectBtn) voxelModePartSelectBtn.disabled = !voxelModePartCubeCount(active.id);
    renderVoxelModeBoneList();
    updateVoxelModeArmatureSummary();
    updateVoxelModeBoneControls();
    updateVoxelModeQuickPoseControls();
    updateVoxelModeIkControls();
  }
  function addVoxelModePart(fromSelection = false) {
    const model = voxelModel();
    const before = cloneVoxelModeModel();
    const parts = voxelModeParts();
    const box = fromSelection ? voxelModeSelectionBox : null;
    const pivot = box ? { x: (box.minX + box.maxX + 1) / 2, y: (box.minY + box.maxY + 1) / 2, z: (box.minZ + box.maxZ + 1) / 2 } : normalizeVoxelOrigin(model.origin, model.width, model.height, model.depth);
    const name = `Part ${parts.length + 1}`;
    const part = { id: voxelModeUniquePartId(name), name, parentId: voxelModeSelectedPart()?.id || parts[0].id, pivot, translation: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 }, visible: true, locked: false, opacity: 1 };
    parts.push(part);
    model.activePartId = part.id;
    model.armature = normalizeVoxelArmature(model.armature, parts, model.width, model.height, model.depth, model.activePartId);
    const boneId = voxelModeBoneByPartId(part.id)?.id || voxelModeArmatureBones()[0]?.id || "";
    if (fromSelection) voxelModeSelectedCubes().forEach(cube => { const stored = voxelModeMap().get(voxelModeKey(cube.x, cube.y, cube.z)); if (stored) { stored.partId = part.id; stored.boneId = boneId; delete stored.weights; } });
    invalidateVoxelModePreviewBlocks();
    syncVoxelModelFromMap();
    pushVoxelModeSnapshotHistory(before);
    renderVoxelMode();
    saveLocal();
    setStatus(fromSelection ? `Created ${part.name} from the selected voxels.` : `Added ${part.name}. Paint and new shapes now use this part.`);
  }
  function assignVoxelModeSelectionToPart() {
    const cubes = voxelModeSelectedCubes();
    const part = voxelModeSelectedPart();
    if (!cubes.length) return setStatus("Select some voxels before assigning a part.");
    const before = cloneVoxelModeModel();
    const boneId = voxelModeBoneByPartId(part.id)?.id || voxelModeArmatureBones()[0]?.id || "";
    cubes.forEach(cube => { const stored = voxelModeMap().get(voxelModeKey(cube.x, cube.y, cube.z)); if (stored) { stored.partId = part.id; stored.boneId = boneId; delete stored.weights; } });
    invalidateVoxelModePreviewBlocks();
    syncVoxelModelFromMap();
    pushVoxelModeSnapshotHistory(before);
    renderVoxelMode();
    saveLocal();
    setStatus(`Assigned ${cubes.length} voxel${cubes.length === 1 ? "" : "s"} to ${part.name}.`);
  }
  function selectVoxelModePartVoxels() {
    const part = voxelModeSelectedPart();
    const cubes = Array.from(voxelModeMap().values()).filter(cube => (cube.partId || voxelModeParts()[0].id) === part.id);
    if (!cubes.length) return setStatus(`${part.name} has no voxels yet.`);
    setVoxelModeSelectionCubes(cubes);
    drawVoxelModeSlice();
    drawVoxelModePreview();
    setStatus(`Selected the voxels in ${part.name}.`);
  }
  function duplicateVoxelModePart() {
    const model = voxelModel();
    const source = voxelModeSelectedPart();
    const cubes = Array.from(voxelModeMap().values()).filter(cube => (cube.partId || voxelModeParts()[0].id) === source.id);
    if (!cubes.length) return setStatus(`${source.name} has no voxels to duplicate.`);
    const axis = voxelModePlaneAxes(model.activePlane).col;
    const values = cubes.map(cube => cube[axis]);
    const span = Math.max(...values) - Math.min(...values) + 1;
    const offsets = [span, -span, span + 1, -(span + 1)];
    const map = voxelModeMap();
    const offset = offsets.find(amount => cubes.every(cube => {
      const next = { ...cube, [axis]: cube[axis] + amount };
      return voxelModeTargetInBounds(next, model) && !map.has(voxelModeKey(next.x, next.y, next.z));
    }));
    if (!offset) return setStatus("The part has no empty room to duplicate on the current canvas axis.");
    const before = cloneVoxelModeModel();
    const name = `${source.name} Copy`;
    const part = { ...clone(source), id: voxelModeUniquePartId(name), name: voxelModeCleanPartName(name, "Part Copy"), parentId: source.parentId || "", translation: { ...source.translation }, rotation: { ...source.rotation }, scale: { ...source.scale }, pivot: { ...source.pivot } };
    voxelModeParts().push(part);
    model.activePartId = part.id;
    model.armature = normalizeVoxelArmature(model.armature, voxelModeParts(), model.width, model.height, model.depth, model.activePartId);
    const boneId = voxelModeBoneByPartId(part.id)?.id || voxelModeArmatureBones()[0]?.id || "";
    const added = cubes.map(cube => { const next = { ...cube, [axis]: cube[axis] + offset, partId: part.id, boneId }; delete next.weights; return next; });
    added.forEach(cube => voxelModeSetCube(cube.x, cube.y, cube.z, cube.color, cube.material, cube.partId, cube.boneId, cube.weights));
    setVoxelModeSelectionCubes(added);
    invalidateVoxelModePreviewBlocks();
    syncVoxelModelFromMap();
    pushVoxelModeSnapshotHistory(before);
    renderVoxelMode();
    saveLocal();
    setStatus(`Duplicated ${source.name} as ${part.name}.`);
  }
  function toggleVoxelModeSoloPart() {
    const model = voxelModel();
    const part = voxelModeSelectedPart();
    model.soloPartId = model.soloPartId === part.id ? "" : part.id;
    invalidateVoxelModePreviewBlocks();
    renderVoxelModePartControls();
    drawVoxelModeSlice();
    drawVoxelModePreview();
    saveLocal();
    setStatus(model.soloPartId ? `Showing only ${part.name}.` : "Showing all visible parts.");
  }
  function deleteVoxelModePart() {
    const model = voxelModel();
    const parts = voxelModeParts();
    const part = voxelModeSelectedPart();
    if (part === parts[0]) return setStatus("The root part cannot be deleted.");
    const before = cloneVoxelModeModel();
    const fallbackId = part.parentId || parts[0].id;
    const removedBoneId = voxelModeBoneByPartId(part.id)?.id || "";
    const fallbackBoneId = voxelModeBoneByPartId(fallbackId)?.id || voxelModeArmatureBones()[0]?.id || "";
    voxelModeMap().forEach(cube => {
      if (cube.partId === part.id) cube.partId = fallbackId;
      if (cube.boneId === removedBoneId) cube.boneId = fallbackBoneId;
    });
    parts.forEach(item => { if (item.parentId === part.id) item.parentId = fallbackId; });
    model.parts = parts.filter(item => item.id !== part.id);
    model.activePartId = fallbackId;
    if (model.soloPartId === part.id) model.soloPartId = "";
    model.armature = normalizeVoxelArmature(model.armature, model.parts, model.width, model.height, model.depth, model.activePartId);
    invalidateVoxelModePreviewBlocks();
    syncVoxelModelFromMap();
    pushVoxelModeSnapshotHistory(before);
    renderVoxelMode();
    saveLocal();
    setStatus(`Deleted ${part.name}. Its voxels were moved to ${voxelModePartById(fallbackId)?.name || "Root"}.`);
  }
  function setVoxelModePartPivotFromSelection() {
    const box = voxelModeSelectionBox;
    if (!box) return setStatus("Select voxels before setting a part pivot.");
    const before = cloneVoxelModeModel();
    const part = voxelModeSelectedPart();
    part.pivot = { x: (box.minX + box.maxX + 1) / 2, y: (box.minY + box.maxY + 1) / 2, z: (box.minZ + box.maxZ + 1) / 2 };
    const model = voxelModel();
    model.armature = normalizeVoxelArmature(model.armature, voxelModeParts(), model.width, model.height, model.depth, model.activePartId);
    invalidateVoxelModeBoneMatrices(true);
    voxelModePreviewDirty = true;
    pushVoxelModeSnapshotHistory(before);
    renderVoxelMode();
    saveLocal();
    setStatus(`Moved the ${part.name} pivot to the selection center.`);
  }
  function resetVoxelModePartPose() {
    const before = PixelBugVoxelPoseHistory.capture(voxelModel());
    const part = voxelModeSelectedPart();
    part.translation = { x: 0, y: 0, z: 0 };
    part.rotation = { x: 0, y: 0, z: 0 }; voxelModeConstrainRotation(part);
    part.scale = { x: 1, y: 1, z: 1 };
    prepareVoxelModePosePreview();
    invalidateVoxelModePosePreview(); solveVoxelModeSavedIk();
    pushVoxelModePoseHistory(before);
    renderVoxelModePartControls();
    drawVoxelModeSlice();
    drawVoxelModePreview();
    saveLocal();
    setStatus(`Reset the ${part.name} pose.`);
  }
  function resetVoxelModeQuickPose() {
    const part = voxelModeQuickPosePart(); if (!part) return; const before = PixelBugVoxelPoseHistory.capture(voxelModel());
    part.translation = { x: 0, y: 0, z: 0 }; part.rotation = { x: 0, y: 0, z: 0 }; voxelModeConstrainRotation(part); part.scale = { x: 1, y: 1, z: 1 }; voxelModeQuickPoseBefore = null;
    prepareVoxelModePosePreview(); invalidateVoxelModePosePreview(); solveVoxelModeSavedIk(); pushVoxelModePoseHistory(before); renderVoxelModePartControls(); updateVoxelModeQuickPoseControls(); drawVoxelModeSlice(); drawVoxelModePreview(); saveLocal();
    setStatus(`Reset ${part.name} within its joint limits.`);
  }
  // Quick posing
  function voxelModeQuickPoseAxis() {
    return ["x", "y", "z"].includes(voxelModeQuickPoseAxisSelect?.value) ? voxelModeQuickPoseAxisSelect.value : "x";
  }
  function voxelModeQuickPosePart() {
    const bone = voxelModeBoneById(voxelModeQuickPoseBoneSelect?.value) || voxelModeSelectedBone();
    return bone ? voxelModePartById(bone.partId) : voxelModeSelectedPart();
  }
  function updateVoxelModeQuickPoseControls() {
    if (!voxelModeQuickPoseBoneSelect) return;
    const armature = voxelModeArmature();
    const active = voxelModeSelectedBone();
    const previous = voxelModeQuickPoseBoneSelect.value;
    voxelModeQuickPoseBoneSelect.innerHTML = "";
    armature.bones.forEach(bone => {
      const option = document.createElement("option");
      option.value = bone.id;
      option.textContent = bone.name;
      voxelModeQuickPoseBoneSelect.appendChild(option);
    });
    voxelModeQuickPoseBoneSelect.value = voxelModeBoneById(previous)?.id || active?.id || armature.bones[0]?.id || "";
    const part = voxelModeQuickPosePart();
    const axis = voxelModeQuickPoseAxis();
    const angle = part ? Number(part.rotation?.[axis]) || 0 : 0;
    const boneId = voxelModeQuickPoseBoneSelect.value;
    const controlled = (armature.ikChains || []).some(chain => chain.enabled !== false && [chain.upperBoneId,chain.endBoneId,chain.footBoneId].includes(boneId));
    const unavailable = !part || part.locked || controlled;
    voxelModeJointLimitControls();
    if (voxelModeQuickPoseRotationInput) {
      voxelModeQuickPoseRotationInput.disabled = unavailable;
      voxelModeQuickPoseRotationInput.value = String(Math.max(-180, Math.min(180, angle)));
    }
    if (voxelModeQuickPoseOutput) voxelModeQuickPoseOutput.textContent = `${Math.round(angle)}°`;
    if (voxelModeQuickPoseMinusBtn) voxelModeQuickPoseMinusBtn.disabled = unavailable;
    if (voxelModeQuickPosePlusBtn) voxelModeQuickPosePlusBtn.disabled = unavailable;
    if (voxelModeQuickPoseResetBtn) voxelModeQuickPoseResetBtn.disabled = unavailable;
    if (voxelModeQuickPoseStatus) {
      const bone = voxelModeBoneById(voxelModeQuickPoseBoneSelect.value);
      const count = bone ? voxelModeCounts().boneCounts.get(bone.id) || 0 : 0;
      voxelModeQuickPoseStatus.textContent = part ? `${part.name} · ${count} bound voxel${count === 1 ? "" : "s"} · ${axis.toUpperCase()} rotation` + (controlled ? " · IK active" : "") : "No bone available";
    }
  }
  function selectVoxelModeQuickPoseBone() {
    const bone = voxelModeBoneById(voxelModeQuickPoseBoneSelect?.value);
    if (!bone) return;
    voxelModeSelectPoseControl(null);
    prepareVoxelModePosePreview();
    const armature = voxelModeArmature();
    armature.activeBoneId = bone.id;
    armature.activeJointId = bone.tailJointId;
    voxelModel().activePartId = bone.partId;
    renderVoxelModePartControls();
    drawVoxelModeSlice();
    drawVoxelModePreview();
    saveLocal();
  }
  function beginVoxelModeQuickPose() {
    if (!voxelModeQuickPoseBefore) voxelModeQuickPoseBefore = PixelBugVoxelPoseHistory.capture(voxelModel());
  }
  function previewVoxelModeQuickPose() {
    const part = voxelModeQuickPosePart();
    if (!part) return;
    beginVoxelModeQuickPose();
    prepareVoxelModePosePreview();
    const axis = voxelModeQuickPoseAxis();
    part.rotation[axis] = Math.max(-180, Math.min(180, Number(voxelModeQuickPoseRotationInput?.value) || 0));
    voxelModeConstrainRotation(part); invalidateVoxelModePosePreview(); solveVoxelModeSavedIk();
    if (voxelModeQuickPoseOutput) voxelModeQuickPoseOutput.textContent = `${Math.round(part.rotation[axis])}°`;
    if (voxelModeQuickPoseStatus) {
      const bone = voxelModeBoneById(voxelModeQuickPoseBoneSelect?.value);
      const count = bone ? voxelModeCounts().boneCounts.get(bone.id) || 0 : 0;
      voxelModeQuickPoseStatus.textContent = `${part.name} · ${count} bound voxel${count === 1 ? "" : "s"} · ${axis.toUpperCase()} ${Math.round(part.rotation[axis])}°`;
    }
    voxelModePoseFastPreview = true; scheduleVoxelModePreviewDraw({ force: true });
  }
  function commitVoxelModeQuickPose() {
    const before = voxelModeQuickPoseBefore || PixelBugVoxelPoseHistory.capture(voxelModel());
    voxelModeQuickPoseBefore = null;
    previewVoxelModeQuickPose();
    voxelModePoseFastPreview = false; clearVoxelModePreviewSchedule(); voxelModeQuickPoseBefore = null;
    pushVoxelModePoseHistory(before);
    renderVoxelModePartControls();
    drawVoxelModePreview();
    saveLocal();
    setStatus(`Posed ${voxelModeQuickPosePart()?.name || "the selected bone"}.`);
  }
  function stepVoxelModeQuickPose(amount) {
    const part = voxelModeQuickPosePart();
    if (!part) return;
    const before = PixelBugVoxelPoseHistory.capture(voxelModel());
    prepareVoxelModePosePreview();
    const axis = voxelModeQuickPoseAxis();
    part.rotation[axis] = Math.max(-180, Math.min(180, (Number(part.rotation[axis]) || 0) + amount));
    voxelModeConstrainRotation(part); invalidateVoxelModePosePreview(); solveVoxelModeSavedIk();
    pushVoxelModePoseHistory(before);
    renderVoxelModePartControls();
    drawVoxelModeSlice();
    drawVoxelModePreview();
    saveLocal();
    setStatus(`Rotated ${part.name} ${amount > 0 ? "forward" : "back"} ${Math.abs(amount)} degrees on ${axis.toUpperCase()}.`);
  }
  // Kinematics controls
  const voxelIkIds = {
    bone: "voxel-ik-bone", x: "voxel-ik-x", y: "voxel-ik-y", z: "voxel-ik-z",
    foot: "voxel-ik-foot", save: "voxel-ik-save", remove: "voxel-ik-remove", exportStatus: "voxel-ik-export-status",
    flip: "voxel-ik-flip", current: "voxel-ik-current", apply: "voxel-ik-apply", status: "voxel-ik-status"
  };
  const voxelIkField = name => document.getElementById(voxelIkIds[name]);
  const voxelIkAxes = ["x", "y", "z"];
  function voxelModeIkLimb(id) {
    const lower = voxelModeBoneById(id), upper = voxelModeBoneById(lower?.parentBoneId);
    if (!upper || upper.tailJointId !== lower.headJointId) return { reason: "Choose a bone with a connected parent." };
    const upperPart = voxelModePartById(upper.partId), lowerPart = voxelModePartById(lower.partId);
    if (!upperPart || !lowerPart || upperPart === lowerPart) return { reason: "The limb needs two distinct bone parts." };
    if (upperPart.locked || lowerPart.locked) return { reason: "Unlock both limb parts to apply IK." };
    if ([upperPart, lowerPart].some(part => voxelIkAxes.some(axis => Math.abs(part.scale[axis] - 1) > 1e-6))) return { reason: "Set both limb bone scales to 1 before applying IK." };
    if (voxelIkAxes.some(axis => Math.abs(lowerPart.translation[axis]) > 1e-6)) return { reason: "Reset the end bone's pose translation to zero." };
    const seen = new Set([upper.id, lower.id]);
    for (let ancestor = voxelModeBoneById(upper.parentBoneId); ancestor; ancestor = voxelModeBoneById(ancestor.parentBoneId)) {
      if (seen.has(ancestor.id)) return { reason: "Check the armature for a parent cycle." };
      seen.add(ancestor.id);
      const part = voxelModePartById(ancestor.partId);
      if (!part || voxelIkAxes.some(axis => Math.abs(part.scale[axis] - part.scale.x) > 1e-6)) return { reason: "IK requires uniform scale on ancestor bones." };
    }
    const head = voxelModeBoneJoint(upper.headJointId)?.position;
    const elbow = voxelModeBoneJoint(upper.tailJointId)?.position;
    const tip = voxelModeBoneJoint(lower.tailJointId)?.position;
    if (!head || !elbow || !tip) return { reason: "The limb has missing joints." };
    const first = Math.hypot(elbow.x - head.x, elbow.y - head.y, elbow.z - head.z);
    const second = Math.hypot(tip.x - elbow.x, tip.y - elbow.y, tip.z - elbow.z);
    if (first < 1e-6 || second < 1e-6) return { reason: "Both bones need a nonzero length." };
    return { upper, lower, upperPart, lowerPart, first, second, tip };
  }
  // Live constraints
  function solveVoxelModeSavedIk() {
    const records = voxelModel().armature?.ikChains || [];
    const results = [];
    for (const record of records) {
      if (record.enabled === false) continue;
      const limb = voxelModeIkLimb(record.endBoneId);
      if (limb.reason || limb.upper.id !== record.upperBoneId) continue;
      const { upper, lower, upperPart, lowerPart, first, second } = limb;
      const matrices = voxelModeBoneMatrices(true);
      const upperBase = voxelModeMatrixMultiply(matrices.pose.get(upper.id), voxelModeMatrixInverse(voxelModeMatrixRotation(upperPart.rotation)));
      const lowerRest = voxelModeMatrixMultiply(voxelModeMatrixInverse(matrices.rest.get(upper.id)), matrices.rest.get(lower.id));
      const result = PixelBugVoxelInverseKinematics.solve({ upperBase, lowerRest, upperRotation: upperPart.rotation, lowerRotation: lowerPart.rotation, first, second, upperLimits: upper.rotationLimits, lowerLimits: lower.rotationLimits, target: record.target, poleTarget: record.pole }, {
        point: voxelModeMatrixPoint, multiply: voxelModeMatrixMultiply, inverse: voxelModeMatrixInverse, rotation: voxelModeMatrixRotation
      });
      if (!result) continue;
      upperPart.rotation = result.upperRotation;
      lowerPart.rotation = result.lowerRotation;
      invalidateVoxelModePosePreview();
      const foot = voxelModeBoneById(record.footBoneId);
      const footPart = voxelModePartById(foot?.partId);
      if (foot && footPart && !footPart.locked && foot.parentBoneId === lower.id && foot.headJointId === lower.tailJointId) {
        const current = voxelModeBoneMatrices(true);
        const base = voxelModeMatrixMultiply(current.pose.get(foot.id), voxelModeMatrixInverse(voxelModeBonePoseMatrix(footPart)));
        const local = voxelModeMatrixMultiply(voxelModeMatrixInverse(base), current.rest.get(foot.id));
        for (let col = 0; col < 3; col++) {
          const i = col * 4, length = Math.hypot(local[i], local[i+1], local[i+2]) || 1;
          for (let row = 0; row < 3; row++) local[i+row] /= length;
        }
        footPart.rotation = PixelBugVoxelInverseKinematics.euler(local); voxelModeConstrainRotation(footPart);
        invalidateVoxelModePosePreview();
      }
      results.push(result);
    }
    return results;
  }
  function voxelModePoseGrabBase(boneId) {
    const bone = voxelModeBoneById(boneId);
    const part = voxelModePartById(bone?.partId);
    if (!bone || !part || part.locked) return null;
    const pose = voxelModeBoneMatrices(true).pose.get(boneId);
    return voxelModeMatrixInverse(voxelModeMatrixMultiply(pose, voxelModeMatrixInverse(voxelModeBonePoseMatrix(part))));
  }
  function voxelModePoseGrab(boneId, initial, inverseBase, delta) {
    const part = voxelModePartById(voxelModeBoneById(boneId)?.partId);
    if (!part || part.locked || !inverseBase) return;
    const local = voxelModeMatrixVector(inverseBase, delta);
    part.translation = Object.fromEntries(voxelIkAxes.map(axis => [axis, Math.max(-96, Math.min(96, initial[axis] + local[axis]))]));
    invalidateVoxelModePosePreview();
    return solveVoxelModeSavedIk();
  }
  // Symmetry actions
  function voxelModeMirrorStatus(message) {
    const output = document.getElementById("voxel-mirror-status");
    if (output) output.textContent = message;
    setStatus(message);
  }
  function mirrorVoxelModeBranch() {
    if (voxelModeAnimationPlaying || voxelModeBoneDraw.active) return voxelModeMirrorStatus("Finish drawing or stop playback before mirroring.");
    const model = voxelModel(), selected = voxelModeSelectedBone();
    const plan = PixelBugVoxelRigTools.mirrorBranch(model, selected?.id);
    if (plan.reason) return voxelModeMirrorStatus(plan.reason);
    const before = cloneVoxelModeModel();
    const armature = voxelModeArmature();
    const sourceRest = voxelModeBoneMatrices(false).rest;
    for (const rename of plan.renames) voxelModePartById(rename.partId).name = rename.name;
    for (const item of plan.additions) {
      model.parts.push(item.part);
      armature.bones.push({ id:item.boneId, partId:item.part.id, roll:0, bindRadius:item.bindRadius, deform:item.deform, ...(item.rotationLimits ? { rotationLimits:item.rotationLimits } : {}) });
    }
    armature.ikChains = [...armature.ikChains,...plan.chains];
    model.activePartId = plan.additions[0].part.id;
    model.armature = normalizeVoxelArmature(armature,model.parts,model.width,model.height,model.depth,model.activePartId);
    invalidateVoxelModeBoneMatrices(true);
    const newBones = voxelModeArmatureBones();
    for (const item of plan.additions) {
      const bone = newBones.find(bone=>bone.id===item.boneId);
      if (bone) bone.roll = PixelBugVoxelRigTools.reflectedRoll(sourceRest.get(item.sourceId),voxelModeBoneRestMatrix(bone));
    }
    model.armature.activeBoneId = plan.selectedId;
    model.armature.activeJointId = newBones.find(bone=>bone.id===plan.selectedId)?.tailJointId || "";
    voxelModeSelectPoseControl(null);
    invalidateVoxelModePreviewBlocks();
    invalidateVoxelModeBoneMatrices(true);
    pushVoxelModeSnapshotHistory(before);
    renderVoxelMode();
    if (voxelModeQuickPoseBoneSelect) { voxelModeQuickPoseBoneSelect.value = plan.selectedId; updateVoxelModeQuickPoseControls(); }
    saveLocal();
    voxelModeMirrorStatus(`Mirrored ${plan.additions.length} bone${plan.additions.length===1?"":"s"}${plan.chains.length?` and ${plan.chains.length} IK chain${plan.chains.length===1?"":"s"}`:""}. Bind voxels to the new bones when ready.`);
  }
  function flipVoxelModePose() {
    if (voxelModeAnimationPlaying || voxelModeBoneDraw.active || voxelModeBoneEdit.active) return voxelModeMirrorStatus("Finish joint editing or stop playback before flipping a pose.");
    const model = voxelModel();
    const before = PixelBugVoxelPoseHistory.capture(model);
    const result = PixelBugVoxelRigTools.flipPose(model,voxelModeBoneMatrices(false).rest,{ multiply:voxelModeMatrixMultiply,inverse:voxelModeMatrixInverse,rotation:voxelModeMatrixRotation,euler:PixelBugVoxelInverseKinematics.euler });
    if (!result.updates.length) return voxelModeMirrorStatus("No unlocked matching side or center bones to flip.");
    for (const update of result.updates) {
      const part = voxelModePartById(update.partId);
      part.translation = update.translation;
      part.rotation = update.rotation; voxelModeConstrainRotation(part);
      part.scale = update.scale;
    }
    model.armature.ikChains = result.chains;
    prepareVoxelModePosePreview();
    invalidateVoxelModePosePreview();
    solveVoxelModeSavedIk();
    for (const chain of result.chains) voxelModeSyncIkTarget(chain.endBoneId);
    pushVoxelModePoseHistory(before);
    renderVoxelMode();
    saveLocal();
    voxelModeMirrorStatus(`Flipped ${result.paired} paired bones and center controls. Unmatched or locked side bones were skipped.`);
  }
  // Gizmo selection
  function voxelModeSelectPoseControl(control) {
    voxelModePoseControl = control ? { ...control, model:voxelModel() } : null;
  }
  function voxelModePoseGizmoSelection(bone, action) {
    if (!bone) return null;
    const model = voxelModel(), part = voxelModePartById(bone.partId);
    const selected = voxelModePoseControl;
    if (selected?.model===model && selected.endBoneId===bone.id) {
      const chain = (model.armature.ikChains||[]).find(item=>item.enabled!==false && item.endBoneId===selected.endBoneId);
      if (chain) return { mode:"move",boneId:bone.id,endBoneId:chain.endBoneId,kind:selected.kind,world:chain[selected.kind] };
    }
    if (!part || part.locked || (model.armature.ikChains||[]).some(chain=>chain.enabled!==false && [chain.upperBoneId,chain.endBoneId,chain.footBoneId].includes(bone.id))) return null;
    const parent = voxelModeBoneById(bone.parentBoneId), connected = parent && parent.tailJointId===bone.headJointId;
    const head = voxelModeBoneJoint(bone.headJointId)?.position;
    if (!head) return null;
    const world = voxelModeBoneTransformPoint(head,bone.id,true);
    return { mode:action==="grab"&&!connected?"move":"rotate",boneId:bone.id,world,matrix:voxelModeBoneMatrices(true).pose.get(bone.id) };
  }
  function voxelModeRotatePoseRing(boneId, initial, axis, angle) {
    const part = voxelModePartById(voxelModeBoneById(boneId)?.partId);
    if (!part || part.locked) return;
    const delta = { x:0,y:0,z:0,[axis]:angle };
    part.rotation = PixelBugVoxelInverseKinematics.euler(voxelModeMatrixMultiply(voxelModeMatrixRotation(initial),voxelModeMatrixRotation(delta)));
    voxelModeConstrainRotation(part);
    invalidateVoxelModePosePreview();
    solveVoxelModeSavedIk();
    return part.rotation;
  }
  function voxelModeSyncIkTarget(id) {
    const field = voxelIkField("bone");
    if (field?.value === id) voxelModeLoadSavedIk();
  }
  function voxelModeIkCurrentTip() {
    const bone = voxelModeBoneById(voxelIkField("bone")?.value);
    const tip = voxelModeBoneJoint(bone?.tailJointId)?.position;
    if (!tip) return;
    const point = voxelModeBoneTransformPoint(tip, bone.id, true);
    voxelIkAxes.forEach(axis => { voxelIkField(axis).value = String(Number(point[axis].toFixed(3))); });
    voxelModeIkTip = voxelIkAxes.map(axis => point[axis].toFixed(3)).join(", ");
    voxelIkField("flip").checked = false;
    const limb = voxelModeIkLimb(bone.id);
    voxelIkField("status").textContent = limb.reason || "Current tip loaded. Change the target and apply IK.";
  }
  // Export controls
  function voxelModeSavedIk(id) {
    return (voxelModel().armature.ikChains || []).find(chain => chain.endBoneId === id);
  }
  function voxelModeLoadSavedIk() {
    const record = voxelModeSavedIk(voxelIkField("bone").value);
    if (!record) return voxelModeIkCurrentTip();
    voxelIkAxes.forEach(axis => { voxelIkField(axis).value = String(record.target[axis]); });
    voxelIkField("flip").checked = false;
    voxelIkField("status").textContent = "Saved IK target loaded.";
  }
  function updateVoxelModeIkExportControls(limb, reload) {
    const foot = voxelIkField("foot");
    if (!foot) return;
    const previous = foot.value, record = voxelModeSavedIk(voxelIkField("bone").value);
    foot.replaceChildren();
    const option = document.createElement("option");
    option.value = ""; option.textContent = "None"; foot.appendChild(option);
    if (!limb.reason) voxelModeArmatureBones().filter(bone => bone.parentBoneId === limb.lower.id && bone.headJointId === limb.lower.tailJointId).forEach(bone => {
      const item = document.createElement("option");
      item.value = bone.id; item.textContent = bone.name; foot.appendChild(item);
    });
    foot.value = reload ? record?.footBoneId || "" : previous;
    if (!foot.value) foot.value = "";
    foot.disabled = Boolean(limb.reason);
    voxelIkField("save").disabled = Boolean(limb.reason);
    voxelIkField("remove").disabled = !record;
    voxelIkField("exportStatus").textContent = record ? (record.enabled === false ? "FK active · IK controls saved." : "IK active · Target and pole control the limb.") : "No Live IK saved for this limb.";
    const mode = document.getElementById("voxel-ik-mode");
    if (mode) {
      mode.disabled = !record || (record.enabled === false && Boolean(limb.reason));
      mode.textContent = record?.enabled === false ? "Switch to IK" : "Switch to FK";
    }
  }
  // Target matching
  function matchVoxelModeIkToPose(record, limb = voxelModeIkLimb(record.endBoneId)) {
    if (limb.reason) return false;
      const head = voxelModeBoneTransformPoint(voxelModeBoneJoint(limb.upper.headJointId).position, limb.upper.id, true), knee = voxelModeBoneTransformPoint(voxelModeBoneJoint(limb.upper.tailJointId).position, limb.upper.id, true);
      const tip = voxelModeBoneTransformPoint(limb.tip, limb.lower.id, true);
      const delta = voxelIkAxes.map(axis => tip[axis]-head[axis]), bend = voxelIkAxes.map(axis => knee[axis]-head[axis]);
      const squared = delta.reduce((sum,value)=>sum+value*value,0);
      const projection = squared > 1e-8 ? bend.reduce((sum,value,index)=>sum+value*delta[index],0)/squared : 0;
      const offset = bend.map((value,index)=>value-delta[index]*projection);
      if (Math.hypot(...offset)>1e-6) record.pole = Object.fromEntries(voxelIkAxes.map((axis,index)=>[axis,knee[axis]+offset[index]*2]));
      if (Math.hypot(...voxelIkAxes.map(axis=>record.pole[axis]-tip[axis]))<1e-6) record.pole = { ...tip, z:tip.z+1 };
      record.target = tip; return true;
  }
  // Mode switching
  function switchVoxelModeIk() {
    const model = voxelModel(), id = voxelIkField("bone").value, record = voxelModeSavedIk(id);
    if (!record || voxelModeAnimationPlaying || voxelModeBoneDraw.active) return;
    const before = PixelBugVoxelPoseHistory.capture(model);
    if (record.enabled !== false) {
      record.enabled = false;
      voxelModeSelectPoseControl(null);
    } else {
      const limb = voxelModeIkLimb(id);
      if (limb.reason) { setStatus(limb.reason); return; }
      matchVoxelModeIkToPose(record, limb);
      delete record.enabled;
      solveVoxelModeSavedIk();
    }
    prepareVoxelModePosePreview();
    invalidateVoxelModePosePreview();
    pushVoxelModePoseHistory(before);
    voxelModeLoadSavedIk();
    updateVoxelModeIkExportControls(voxelModeIkLimb(id), true);
    renderVoxelModePartControls();
    drawVoxelModeSlice(); drawVoxelModePreview(); saveLocal();
    setStatus(record.enabled === false ? "FK active. Rotate limb bones directly." : "IK active. Target matched to the current tip.");
  }
  function removeVoxelModeIk() {
    const model = voxelModel(), id = voxelIkField("bone").value;
    if (!voxelModeSavedIk(id)) return;
    const before = cloneVoxelModeModel();
    model.armature.ikChains = model.armature.ikChains.filter(chain => chain.endBoneId !== id);
    pushVoxelModeSnapshotHistory(before);
    voxelModeSelectPoseControl(null);
    updateVoxelModeIkControls();
    renderVoxelModePartControls(); drawVoxelModePreview();
    saveLocal();
    setStatus("Removed the saved IK constraint.");
  }
  function updateVoxelModeIkControls() {
    const select = voxelIkField("bone");
    if (!select) return;
    const model = voxelModel(), previous = select.value;
    const changedModel = voxelModeIkModel !== model;
    voxelModeIkModel = model;
    const bones = voxelModeArmatureBones().filter(bone => {
      const parent = voxelModeBoneById(bone.parentBoneId);
      return parent && parent.tailJointId === bone.headJointId;
    });
    select.replaceChildren();
    if (!bones.length) {
      const option = document.createElement("option");
      option.value = "";
      option.textContent = "No connected limb";
      select.appendChild(option);
    }
    bones.forEach(bone => {
      const option = document.createElement("option");
      option.value = bone.id;
      option.textContent = `${voxelModeBoneById(bone.parentBoneId).name} → ${bone.name}`;
      select.appendChild(option);
    });
    select.value = (!changedModel && bones.some(bone => bone.id === previous) ? previous : bones.find(bone => bone.id === model.armature.activeBoneId)?.id || bones[0]?.id) || "";
    select.disabled = !bones.length;
    const limb = voxelModeIkLimb(select.value);
    voxelIkField("current").disabled = !bones.length;
    [...voxelIkAxes, "flip", "apply"].forEach(name => { voxelIkField(name).disabled = Boolean(limb.reason); });
    if (limb.reason) voxelIkField("status").textContent = bones.length ? limb.reason : "Draw two connected bones to begin.";
    else {
      if (changedModel || previous !== select.value || voxelIkField("status").dataset.valid !== "true") voxelModeLoadSavedIk();
      else {
        const point = voxelModeBoneTransformPoint(limb.tip, limb.lower.id, true);
        const tip = voxelIkAxes.map(axis => point[axis].toFixed(3)).join(", ");
        if (tip !== voxelModeIkTip) {
          voxelModeIkTip = tip;
          const record = voxelModeSavedIk(select.value);
          const gap = record && record.enabled !== false ? Math.hypot(...voxelIkAxes.map(axis => point[axis]-record.target[axis])) : 0;
          voxelIkField("status").textContent = gap > 0.01 ? `Current tip: ${tip}. Target gap: ${gap.toFixed(2)} voxels (reach or limits).` : `Current tip: ${tip}. Target unchanged.`;
        }
      }
    }
    updateVoxelModeIkExportControls(limb, changedModel || previous !== select.value);
    voxelIkField("status").dataset.valid = String(!limb.reason);
  }
  function applyVoxelModeIk(saveConstraint = false) {
    const status = voxelIkField("status");
    const limb = voxelModeIkLimb(voxelIkField("bone").value);
    if (limb.reason) { status.textContent = limb.reason; return; }
    const target = Object.fromEntries(voxelIkAxes.map(axis => [axis, voxelIkField(axis).valueAsNumber]));
    if (voxelIkAxes.some(axis => !Number.isFinite(target[axis]) || Math.abs(target[axis]) > 1000000)) {
      status.textContent = "Enter a valid X, Y and Z target within the allowed range.";
      return;
    }
    if (voxelModeBoneDraw.active) { status.textContent = "Finish the bone chain before applying IK."; return; }
    if (voxelModeAnimationPlaying) { status.textContent = "Stop animation playback before applying IK."; return; }
    const { upper, lower, upperPart, lowerPart, first, second } = limb;
    const matrices = voxelModeBoneMatrices(true);
    const upperBase = voxelModeMatrixMultiply(matrices.pose.get(upper.id), voxelModeMatrixInverse(voxelModeMatrixRotation(upperPart.rotation)));
    const baseScale = Math.hypot(upperBase[0], upperBase[1], upperBase[2]);
    if (!Number.isFinite(baseScale) || baseScale < 0.001 || baseScale > 1000000) {
      status.textContent = "The ancestor scale is outside the supported IK range.";
      return;
    }
    const lowerRest = voxelModeMatrixMultiply(voxelModeMatrixInverse(matrices.rest.get(upper.id)), matrices.rest.get(lower.id));
    const result = PixelBugVoxelInverseKinematics.solve({ upperBase, lowerRest, upperRotation: upperPart.rotation, lowerRotation: lowerPart.rotation, first, second, upperLimits: upper.rotationLimits, lowerLimits: lower.rotationLimits, target, flip: voxelIkField("flip").checked }, {
      point: voxelModeMatrixPoint, multiply: voxelModeMatrixMultiply, inverse: voxelModeMatrixInverse, rotation: voxelModeMatrixRotation
    });
    if (!result) { status.textContent = "Could not solve this limb. Check the rig and target."; return; }
    const model = voxelModel();
    const saved = model.armature.ikChains || [];
    const footBoneId = saveConstraint ? voxelIkField("foot")?.value || "" : "";
    if (saveConstraint) {
      if (upper.parentBoneId && voxelIkAxes.some(axis => Math.abs(upperPart.translation[axis]) > 1e-6)) {
        status.textContent = "Reset the connected parent bone's pose translation before saving Blender IK.";
        return;
      }
      const ids = new Set([upper.id, lower.id, footBoneId].filter(Boolean));
      if (saved.some(chain => chain.endBoneId !== lower.id && [chain.upperBoneId, chain.endBoneId, chain.footBoneId].some(id => ids.has(id)))) {
        status.textContent = "This limb overlaps a saved Blender IK chain. Remove that constraint first.";
        return;
      }
      if (voxelIkAxes.some(axis => Math.abs(result.pole[axis]) > 1000000)) { status.textContent = "The pole is outside the supported range."; return; }
    }
    const before = saveConstraint ? cloneVoxelModeModel() : PixelBugVoxelPoseHistory.capture(model);
    upperPart.rotation = result.upperRotation;
    lowerPart.rotation = result.lowerRotation;
    prepareVoxelModePosePreview();
    invalidateVoxelModePosePreview();
    if (saveConstraint) {
      model.armature.ikChains = [...saved.filter(chain => chain.endBoneId !== lower.id), { upperBoneId: upper.id, endBoneId: lower.id, target, pole: result.pole, footBoneId }];
      solveVoxelModeSavedIk();
      pushVoxelModeSnapshotHistory(before);
    } else pushVoxelModePoseHistory(before);
    voxelIkField("flip").checked = false;
    renderVoxelModePartControls();
    drawVoxelModeSlice();
    drawVoxelModePreview();
    saveLocal();
    const reached = voxelIkAxes.map(axis => result.reached[axis].toFixed(2)).join(", ");
    const message = result.error < 0.01 ? `IK applied. Tip: ${reached}.` : `Target outside reach or joint limits. Nearest tip: ${reached}. Distance: ${result.error.toFixed(2)} voxels.`;
    status.textContent = message;
    setStatus(message);
  }
  function bindVoxelModeIkControls() {
    const select = voxelIkField("bone");
    if (!select) return;
    select.onchange = () => { voxelModeLoadSavedIk(); updateVoxelModeIkControls(); updateVoxelModeIkExportControls(voxelModeIkLimb(select.value), true); };
    voxelIkField("current").onclick = voxelModeIkCurrentTip;
    voxelIkField("apply").onclick = () => applyVoxelModeIk(false);
    if (voxelIkField("save")) voxelIkField("save").onclick = () => applyVoxelModeIk(true);
    if (voxelIkField("remove")) voxelIkField("remove").onclick = removeVoxelModeIk;
    const mode = document.getElementById("voxel-ik-mode");
    if (mode) mode.onclick = switchVoxelModeIk;
    const save = document.getElementById("voxel-limit-save"), clear = document.getElementById("voxel-limit-clear");
    if (save) save.onclick = () => voxelModeSaveJointLimits();
    if (clear) clear.onclick = () => voxelModeSaveJointLimits(true);
  }
  function voxelModeRotateVector(point, rotation = {}) {
    let { x, y, z } = point;
    const rx = voxelAngle(rotation.x || 0);
    const ry = voxelAngle(rotation.y || 0);
    const rz = voxelAngle(rotation.z || 0);
    let c = Math.cos(rx), s = Math.sin(rx);
    [y, z] = [y * c - z * s, y * s + z * c];
    c = Math.cos(ry); s = Math.sin(ry);
    [x, z] = [x * c + z * s, -x * s + z * c];
    c = Math.cos(rz); s = Math.sin(rz);
    [x, y] = [x * c - y * s, x * s + y * c];
    return { x, y, z };
  }
  function voxelModePartTransformPoint(point, partId, includePose = voxelModel().rigPreview !== false) {
    if (!includePose) return { ...point };
    let output = { ...point };
    const seen = new Set();
    let part = voxelModePartById(partId) || voxelModeParts()[0];
    while (part && !seen.has(part.id)) {
      seen.add(part.id);
      const relative = { x: (output.x - part.pivot.x) * part.scale.x, y: (output.y - part.pivot.y) * part.scale.y, z: (output.z - part.pivot.z) * part.scale.z };
      const rotated = voxelModeRotateVector(relative, part.rotation);
      output = { x: part.pivot.x + part.translation.x + rotated.x, y: part.pivot.y + part.translation.y + rotated.y, z: part.pivot.z + part.translation.z + rotated.z };
      part = voxelModePartById(part.parentId);
    }
    return output;
  }
  function voxelModePartTransformNormal(normal, partId, includePose = voxelModel().rigPreview !== false) {
    if (!includePose) return { ...normal };
    let output = { ...normal };
    const seen = new Set();
    let part = voxelModePartById(partId) || voxelModeParts()[0];
    while (part && !seen.has(part.id)) {
      seen.add(part.id);
      output = voxelModeRotateVector(output, part.rotation);
      part = voxelModePartById(part.parentId);
    }
    const length = Math.hypot(output.x, output.y, output.z) || 1; return { x: output.x / length, y: output.y / length, z: output.z / length };
  }
  // Bone transforms
  function voxelModeMatrixIdentity() {
    return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  }
  function voxelModeMatrixMultiply(left, right) {
    const output = new Array(16).fill(0);
    for (let column = 0; column < 4; column++) for (let row = 0; row < 4; row++) {
      for (let index = 0; index < 4; index++) output[column * 4 + row] += left[index * 4 + row] * right[column * 4 + index];
    }
    return output;
  }
  function voxelModeMatrixTranslation(x = 0, y = 0, z = 0) {
    return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
  }
  function voxelModeMatrixScale(x = 1, y = 1, z = 1) {
    return [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];
  }
  function voxelModeMatrixRotation(rotation = {}) {
    const rx = voxelAngle(Number(rotation.x) || 0);
    const ry = voxelAngle(Number(rotation.y) || 0);
    const rz = voxelAngle(Number(rotation.z) || 0);
    const cx = Math.cos(rx), sx = Math.sin(rx);
    const cy = Math.cos(ry), sy = Math.sin(ry);
    const cz = Math.cos(rz), sz = Math.sin(rz);
    const x = [1, 0, 0, 0, 0, cx, sx, 0, 0, -sx, cx, 0, 0, 0, 0, 1];
    const y = [cy, 0, -sy, 0, 0, 1, 0, 0, sy, 0, cy, 0, 0, 0, 0, 1];
    const z = [cz, sz, 0, 0, -sz, cz, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    return voxelModeMatrixMultiply(z, voxelModeMatrixMultiply(y, x));
  }
  function voxelModeMatrixInverse(matrix) {
    const a00 = matrix[0], a01 = matrix[1], a02 = matrix[2], a03 = matrix[3];
    const a10 = matrix[4], a11 = matrix[5], a12 = matrix[6], a13 = matrix[7];
    const a20 = matrix[8], a21 = matrix[9], a22 = matrix[10], a23 = matrix[11];
    const a30 = matrix[12], a31 = matrix[13], a32 = matrix[14], a33 = matrix[15];
    const b00 = a00 * a11 - a01 * a10;
    const b01 = a00 * a12 - a02 * a10;
    const b02 = a00 * a13 - a03 * a10;
    const b03 = a01 * a12 - a02 * a11;
    const b04 = a01 * a13 - a03 * a11;
    const b05 = a02 * a13 - a03 * a12;
    const b06 = a20 * a31 - a21 * a30;
    const b07 = a20 * a32 - a22 * a30;
    const b08 = a20 * a33 - a23 * a30;
    const b09 = a21 * a32 - a22 * a31;
    const b10 = a21 * a33 - a23 * a31;
    const b11 = a22 * a33 - a23 * a32;
    let determinant = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (Math.abs(determinant) < 1e-10) return voxelModeMatrixIdentity();
    determinant = 1 / determinant;
    return [
      (a11 * b11 - a12 * b10 + a13 * b09) * determinant,
      (a02 * b10 - a01 * b11 - a03 * b09) * determinant,
      (a31 * b05 - a32 * b04 + a33 * b03) * determinant,
      (a22 * b04 - a21 * b05 - a23 * b03) * determinant,
      (a12 * b08 - a10 * b11 - a13 * b07) * determinant,
      (a00 * b11 - a02 * b08 + a03 * b07) * determinant,
      (a32 * b02 - a30 * b05 - a33 * b01) * determinant,
      (a20 * b05 - a22 * b02 + a23 * b01) * determinant,
      (a10 * b10 - a11 * b08 + a13 * b06) * determinant,
      (a01 * b08 - a00 * b10 - a03 * b06) * determinant,
      (a30 * b04 - a31 * b02 + a33 * b00) * determinant,
      (a21 * b02 - a20 * b04 - a23 * b00) * determinant,
      (a11 * b07 - a10 * b09 - a12 * b06) * determinant,
      (a00 * b09 - a01 * b07 + a02 * b06) * determinant,
      (a31 * b01 - a30 * b03 - a32 * b00) * determinant,
      (a20 * b03 - a21 * b01 + a22 * b00) * determinant
    ];
  }
  function voxelModeMatrixPoint(matrix, point) {
    return {
      x: matrix[0] * point.x + matrix[4] * point.y + matrix[8] * point.z + matrix[12],
      y: matrix[1] * point.x + matrix[5] * point.y + matrix[9] * point.z + matrix[13],
      z: matrix[2] * point.x + matrix[6] * point.y + matrix[10] * point.z + matrix[14]
    };
  }
  function voxelModeMatrixVector(matrix, point) {
    return {
      x: matrix[0] * point.x + matrix[4] * point.y + matrix[8] * point.z,
      y: matrix[1] * point.x + matrix[5] * point.y + matrix[9] * point.z,
      z: matrix[2] * point.x + matrix[6] * point.y + matrix[10] * point.z
    };
  }
  function voxelModeVectorNormalize(point, fallback = { x: 0, y: 1, z: 0 }) {
    const length = Math.hypot(point.x, point.y, point.z);
    return length > 1e-8 ? { x: point.x / length, y: point.y / length, z: point.z / length } : { ...fallback };
  }
  function voxelModeVectorCross(left, right) {
    return { x: left.y * right.z - left.z * right.y, y: left.z * right.x - left.x * right.z, z: left.x * right.y - left.y * right.x };
  }
  function voxelModeBoneRestMatrix(bone) {
    const head = voxelModeBoneJoint(bone?.headJointId)?.position || voxelModePartById(bone?.partId)?.pivot || voxelModel().origin;
    const tail = voxelModeBoneJoint(bone?.tailJointId)?.position || { x: head.x, y: head.y + 1, z: head.z };
    const yAxis = voxelModeVectorNormalize({ x: tail.x - head.x, y: tail.y - head.y, z: tail.z - head.z });
    const reference = Math.abs(yAxis.z) < 0.92 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 };
    let xAxis = voxelModeVectorNormalize(voxelModeVectorCross(yAxis, reference), { x: 1, y: 0, z: 0 });
    let zAxis = voxelModeVectorNormalize(voxelModeVectorCross(xAxis, yAxis), { x: 0, y: 0, z: 1 });
    const roll = voxelAngle(Number(bone?.roll) || 0);
    if (Math.abs(roll) > 1e-8) {
      const cosine = Math.cos(roll), sine = Math.sin(roll);
      const rolledX = { x: xAxis.x * cosine - zAxis.x * sine, y: xAxis.y * cosine - zAxis.y * sine, z: xAxis.z * cosine - zAxis.z * sine };
      const rolledZ = { x: xAxis.x * sine + zAxis.x * cosine, y: xAxis.y * sine + zAxis.y * cosine, z: xAxis.z * sine + zAxis.z * cosine };
      xAxis = rolledX;
      zAxis = rolledZ;
    }
    return [xAxis.x, xAxis.y, xAxis.z, 0, yAxis.x, yAxis.y, yAxis.z, 0, zAxis.x, zAxis.y, zAxis.z, 0, head.x, head.y, head.z, 1];
  }
  function voxelModeBonePoseMatrix(part) {
    const translation = part?.translation || { x: 0, y: 0, z: 0 };
    const rotation = part?.rotation || { x: 0, y: 0, z: 0 };
    const scale = part?.scale || { x: 1, y: 1, z: 1 };
    return voxelModeMatrixMultiply(voxelModeMatrixTranslation(translation.x, translation.y, translation.z), voxelModeMatrixMultiply(voxelModeMatrixRotation(rotation), voxelModeMatrixScale(scale.x, scale.y, scale.z)));
  }
  function invalidateVoxelModeBoneMatrices(resetWeights = true) {
    voxelModeBoneMatrixRevision++; voxelModeBlendedPointCache = new WeakMap();
    voxelModeBoneMatrixCache = { signature: "", rest: new Map(), pose: new Map(), skin: new Map() };
    if (resetWeights) {
      voxelModeBoneWeightRevision++; invalidateVoxelModeSharedWeights();
      voxelModeBoneWeightCache = { revision: voxelModeBoneWeightRevision, values: new Map() };
      voxelModeBoneWeightProfileCache = { revision: -1, entries: [], related: new Map() };
    }
  }
  function invalidateVoxelModePosePreview() {
    invalidateVoxelModeBoneMatrices(false);
    voxelModePreviewDirty = true;
  }
  function voxelModeBoneMatrices(includePose = voxelModel().rigPreview !== false, snapshot = null) {
    const signature = `${voxelModeBoneMatrixRevision}:${includePose ? "pose" : "rest"}`;
    if (!snapshot && voxelModeBoneMatrixCache.signature === signature) return voxelModeBoneMatrixCache;
    const bones = voxelModeArmatureBones();
    const rest = new Map(bones.map(bone => [bone.id, voxelModeBoneRestMatrix(bone)]));
    const pose = new Map();
    const skin = new Map();
    const resolving = new Set();
    const resolve = bone => {
      if (pose.has(bone.id)) return pose.get(bone.id);
      if (resolving.has(bone.id)) {
        const fallback = rest.get(bone.id) || voxelModeMatrixIdentity();
        pose.set(bone.id, fallback);
        return fallback;
      }
      resolving.add(bone.id);
      const restWorld = rest.get(bone.id) || voxelModeMatrixIdentity();
      const parent = voxelModeBoneById(bone.parentBoneId);
      const localRest = parent ? voxelModeMatrixMultiply(voxelModeMatrixInverse(rest.get(parent.id) || voxelModeMatrixIdentity()), restWorld) : restWorld;
      const localPose = includePose ? voxelModeBonePoseMatrix(snapshot ? snapshot[bone.partId] : voxelModePartById(bone.partId)) : voxelModeMatrixIdentity();
      const world = parent ? voxelModeMatrixMultiply(resolve(parent), voxelModeMatrixMultiply(localRest, localPose)) : voxelModeMatrixMultiply(localRest, localPose);
      resolving.delete(bone.id);
      pose.set(bone.id, world);
      skin.set(bone.id, voxelModeMatrixMultiply(world, voxelModeMatrixInverse(restWorld)));
      return world;
    };
    bones.forEach(resolve);
    const result = { signature, rest, pose, skin };
    if (!snapshot) voxelModeBoneMatrixCache = result;
    return result;
  }
  function voxelModeBoneTransformPoint(point, boneId, includePose = voxelModel().rigPreview !== false) {
    if (!includePose) return { ...point };
    const matrix = voxelModeBoneMatrices(true).skin.get(boneId);
    return matrix ? voxelModeMatrixPoint(matrix, point) : { ...point };
  }
  function voxelModeBoneTransformNormal(normal, boneId, includePose = voxelModel().rigPreview !== false) {
    if (!includePose) return { ...normal };
    const matrix = voxelModeBoneMatrices(true).skin.get(boneId);
    const output = matrix ? voxelModeMatrixVector(matrix, normal) : { ...normal };
    return voxelModeVectorNormalize(output, normal);
  }
  function voxelModeBoneSegmentPoints(bone) {
    const head = voxelModeBoneJoint(bone?.headJointId)?.position;
    const tail = voxelModeBoneJoint(bone?.tailJointId)?.position;
    return head && tail ? { head, tail } : null;
  }
  function voxelModeBoneWeightProfile() {
    if (voxelModeBoneWeightProfileCache.revision === voxelModeBoneWeightRevision) return voxelModeBoneWeightProfileCache;
    const model = voxelModel();
    const modelSpan = Math.max(1, Math.max(Number(model.width) || 1, Number(model.height) || 1, Number(model.depth) || 1));
    const bones = voxelModeArmatureBones().filter(bone => bone.deform !== false);
    const rawEntries = bones.map(bone => {
      const segment = voxelModeBoneSegmentPoints(bone);
      if (!segment) return null;
      const length = Math.max(0.001, voxelModePointDistance(segment.head, segment.tail));
      const radius = Math.max(0.25, Number(bone.bindRadius) || 1.5);
      const envelopeRadius = Math.max(radius, length * 0.34, modelSpan * 0.0125);
      return { bone, radius, envelopeRadius, length, segment, depth: voxelModeBoneHierarchyDepth(bone) };
    }).filter(Boolean);
    const entries = rawEntries.filter(entry => !rawEntries.some(other => {
      if (other === entry || other.depth <= entry.depth) return false;
      const sameDirection = voxelModePointDistance(entry.segment.head, other.segment.head) < 0.001 && voxelModePointDistance(entry.segment.tail, other.segment.tail) < 0.001;
      const reverseDirection = voxelModePointDistance(entry.segment.head, other.segment.tail) < 0.001 && voxelModePointDistance(entry.segment.tail, other.segment.head) < 0.001;
      return sameDirection || reverseDirection;
    }));
    const entryIds = new Set(entries.map(entry => entry.bone.id));
    const related = new Map();
    entries.forEach(entry => {
      const bone = entry.bone;
      const ids = new Set([bone.id]);
      if (entryIds.has(bone.parentBoneId)) ids.add(bone.parentBoneId);
      bones.forEach(candidate => {
        if (!entryIds.has(candidate.id)) return;
        if (candidate.parentBoneId === bone.id || candidate.id === bone.parentBoneId || candidate.parentBoneId === bone.parentBoneId) ids.add(candidate.id);
        const parent = voxelModeBoneById(bone.parentBoneId);
        if (parent && candidate.parentBoneId === parent.parentBoneId) ids.add(candidate.id);
      });
      related.set(bone.id, ids);
    });
    voxelModeBoneWeightProfileCache = { revision: voxelModeBoneWeightRevision, entries, related };
    return voxelModeBoneWeightProfileCache;
  }
  function voxelModeBoneWeightCandidates(point) {
    const profile = voxelModeBoneWeightProfile();
    const entries = profile.entries.map(entry => {
      const distance = voxelModeDistanceToSegment(point, entry.segment.head, entry.segment.tail);
      const normalizedDistance = distance / Math.max(0.25, entry.envelopeRadius);
      return { ...entry, distance, normalizedDistance };
    }).sort((left, right) => left.normalizedDistance - right.normalizedDistance || left.distance - right.distance || right.depth - left.depth || left.bone.id.localeCompare(right.bone.id));
    if (!entries.length) return [];
    const nearest = entries[0];
    const related = profile.related.get(nearest.bone.id) || new Set([nearest.bone.id]);
    const normalizedLimit = Math.max(nearest.normalizedDistance + 1.15, nearest.normalizedDistance * 2.2 + 0.25);
    const candidates = entries.filter((entry, index) => index === 0 || related.has(entry.bone.id) || entry.normalizedDistance <= nearest.normalizedDistance + 0.2).filter(entry => entry.normalizedDistance <= normalizedLimit || related.has(entry.bone.id)).slice(0, 8);
    return candidates.length ? candidates : [nearest];
  }
  function voxelModePointInfluences(point) {
    if (voxelModeBoneWeightCache.revision !== voxelModeBoneWeightRevision) voxelModeBoneWeightCache = { revision: voxelModeBoneWeightRevision, values: new Map() };
    const key = `${Number(point.x).toFixed(4)},${Number(point.y).toFixed(4)},${Number(point.z).toFixed(4)}`;
    if (voxelModeBoneWeightCache.values.has(key)) return voxelModeBoneWeightCache.values.get(key);
    const candidates = voxelModeBoneWeightCandidates(point);
    if (!candidates.length) return [];
    const nearest = candidates[0];
    const related = voxelModeBoneWeightProfile().related.get(nearest.bone.id) || new Set([nearest.bone.id]);
    const weighted = candidates.map(entry => {
      const squared = entry.normalizedDistance * entry.normalizedDistance;
      const envelopeScore = 1 / ((1 + squared) * (1 + squared));
      const relationshipScore = entry.bone.id === nearest.bone.id ? 1.12 : related.has(entry.bone.id) ? 1.05 : 1;
      return { boneId: entry.bone.id, weight: Math.max(1e-8, envelopeScore * relationshipScore) };
    }).sort((left, right) => right.weight - left.weight || left.boneId.localeCompare(right.boneId)).slice(0, 4);
    const total = weighted.reduce((sum, item) => sum + item.weight, 0) || 1;
    const result = weighted.map(item => ({ boneId: item.boneId, weight: item.weight / total }));
    voxelModeBoneWeightCache.values.set(key, result);
    return result;
  }
  // Shared weights
  function invalidateVoxelModeSharedWeights() {
    voxelModeSharedWeightCache = null; voxelModeBlendedPointCache = new WeakMap();
  }
  function voxelModeCubeInfluences(cube, point) {
    const bone = voxelModeBoneById(cube?.boneId), model = voxelModel();
    if (model.deformationMode === "rigid") return bone && bone.deform !== false ? [{ boneId: bone.id, weight: 1 }] : [];
    const map = voxelModeMap();
    if (!voxelModeSharedWeightCache || voxelModeSharedWeightCache.model !== model || voxelModeSharedWeightCache.map !== map) {
      voxelModeSharedWeightCache = { model, map, valid: new Set(voxelModeArmatureBones().filter(item => item.deform !== false).map(item => item.id)), values: new Map() }; voxelModeBlendedPointCache = new WeakMap();
    }
    const { valid, values } = voxelModeSharedWeightCache;
    if (!valid.size) return [];
    const key = voxelModeKey(point.x, point.y, point.z); let shared = values.get(key);
    if (!shared) {
      shared = VoxelWeighting?.sharedPointWeights(point, (x, y, z) => map.get(voxelModeKey(x, y, z)), () => voxelModePointInfluences(point), valid) || [];
      if (values.size < 100000) values.set(key, shared);
    }
    if (shared.length) return shared;
    const manual = VoxelWeighting?.manual(cube?.weights, valid) || []; if (manual.length) return manual;
    const automatic = voxelModePointInfluences(point);
    return automatic.length ? automatic : bone && bone.deform !== false ? [{ boneId: bone.id, weight: 1 }] : [];
  }
  // Pose blending
  function voxelModeBlendPoint(point, influences, includePose) {
    if (!influences.length) return { ...point };
    const cached = voxelModeBlendedPointCache.get(influences);
    if (cached && cached.x === point.x && cached.y === point.y && cached.z === point.z && cached.includePose === includePose) return { ...cached.result };
    const matrices = includePose ? voxelModeBoneMatrices(true).skin : null;
    const result = VoxelWeighting.blendPreparedPoint(point, influences, (value, boneId) => {
      const matrix = matrices?.get(boneId); return matrix ? voxelModeMatrixPoint(matrix, value) : value;
    });
    voxelModeBlendedPointCache.set(influences, { ...point, includePose, result });
    return { ...result };
  }
  function voxelModeBlendNormal(normal, influences, includePose) {
    if (!influences.length) return { ...normal };
    const output = VoxelWeighting.blendPreparedPoint(normal, influences, (value, boneId) => voxelModeBoneTransformNormal(value, boneId, includePose));
    const length = Math.hypot(output.x, output.y, output.z) || 1; return { x: output.x / length, y: output.y / length, z: output.z / length };
  }
  function voxelModeCubeTransformPoint(cube, point, includePose = voxelModel().rigPreview !== false) { const bone = voxelModeBoneById(cube?.boneId); if (!includePose) return { ...point }; if (voxelModel().deformationMode === "rigid") return bone && bone.deform !== false ? voxelModeBoneTransformPoint(point, bone.id, true) : voxelModePartTransformPoint(point, cube?.partId, true); const influences = voxelModeCubeInfluences(cube, point); return influences.length ? voxelModeBlendPoint(point, influences, true) : voxelModePartTransformPoint(point, cube?.partId, true); }
  function voxelModeCubeTransformNormal(cube, normal, includePose = voxelModel().rigPreview !== false, samplePoint = null) { const bone = voxelModeBoneById(cube?.boneId); if (!includePose) return { ...normal }; if (voxelModel().deformationMode === "rigid") return bone && bone.deform !== false ? voxelModeBoneTransformNormal(normal, bone.id, true) : voxelModePartTransformNormal(normal, cube?.partId, true); const influences = voxelModeCubeInfluences(cube, samplePoint || voxelModeCubeCenter(cube)); return influences.length ? voxelModeBlendNormal(normal, influences, true) : voxelModePartTransformNormal(normal, cube?.partId, true); }

  return {
    prepareVoxelModePosePreview, matchVoxelModeIkToPose, voxelModeReadPartFields, beginVoxelModePoseInput, previewVoxelModePartPose,
    commitVoxelModePartPose, renderVoxelModePartControls, addVoxelModePart, assignVoxelModeSelectionToPart,
    selectVoxelModePartVoxels, duplicateVoxelModePart, toggleVoxelModeSoloPart, deleteVoxelModePart,
    setVoxelModePartPivotFromSelection, resetVoxelModePartPose, resetVoxelModeQuickPose, voxelModeQuickPoseAxis,
    voxelModeQuickPosePart, updateVoxelModeQuickPoseControls, selectVoxelModeQuickPoseBone,
    beginVoxelModeQuickPose, previewVoxelModeQuickPose, commitVoxelModeQuickPose, stepVoxelModeQuickPose,
    voxelModePartTransformPoint, voxelModeMatrixIdentity, voxelModeMatrixMultiply, voxelModeMatrixTranslation,
    voxelModeMatrixScale, voxelModeMatrixRotation, voxelModeMatrixInverse, voxelModeBoneRestMatrix,
    voxelModeBonePoseMatrix, invalidateVoxelModeBoneMatrices, invalidateVoxelModePosePreview,
    voxelModeBoneTransformPoint, voxelModePointInfluences, voxelModeCubeInfluences, voxelModeCubeTransformPoint,
    voxelModeCubeTransformNormal, voxelModeBoneMatrices, updateVoxelModeIkControls, bindVoxelModeIkControls, solveVoxelModeSavedIk, voxelModePoseGrabBase, voxelModePoseGrab, voxelModeSyncIkTarget, mirrorVoxelModeBranch, flipVoxelModePose, voxelModePoseGizmoSelection, voxelModeSelectPoseControl, voxelModeRotatePoseRing, voxelModeConstrainRotation, invalidateVoxelModeSharedWeights
  };
})();
