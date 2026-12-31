const {
  voxelModeParts, voxelModePartById, voxelModeSelectedPart, voxelModePartVisible, voxelModePartOpacity,
  voxelModePartLocked, activateVoxelModeTab, voxelModePoseModeActive, setupVoxelModeTabs,
  voxelModePartCubeCount, voxelModeUniquePartId, voxelModePartDescendants, voxelModeDistanceToSegment,
  voxelModeArmature, voxelModeArmatureParts, voxelModeArmatureJoints, voxelModeArmatureBones,
  voxelModeBoneById, voxelModeBoneByPartId, voxelModeSelectedBone, voxelModeBoneJoint, voxelModeJointPart,
  voxelModeJointBones, voxelModeSelectedJoint, voxelModeJointLabel, voxelModeSelectArmaturePoint,
  voxelModeSetJointPosition, updateVoxelModeJointEditor, readVoxelModeJointFields, reparentVoxelModeBone,
  addVoxelModeBone, extrudeVoxelModeBone, beginVoxelModeBoneExtrude, insertVoxelModeBoneJoint,
  dissolveVoxelModeBone, toggleVoxelModeBoneEdit, voxelModeJointDragPosition, voxelModeBoneDragInteraction, voxelModePoseDragFrame, voxelModePoseDragDelta, voxelModeProjectedWorldPoint,
  voxelModeArmatureReport, updateVoxelModeArmatureSummary, renderVoxelModeBoneList, autoBindVoxelModeArmature,
  validateVoxelModeArmature, voxelModeBonePointFromHit, updateVoxelModeBindControls, toggleVoxelModeBindPaint,
  setVoxelModeBindingView, updateVoxelModeWeightControls, toggleVoxelModeWeightPaint,
  applyVoxelModeWeightPaint, clearVoxelModePaintedWeights, applyVoxelModeBindingPaint,
  voxelModeReadBoneFields, updateVoxelModeBoneControls, clearVoxelModeBoneDrawAnchor,
  finishVoxelModeBoneChain, toggleVoxelModeBoneDraw, placeVoxelModeBoneJoint
} = (() => {
  // Module state
  let voxelModeArmatureLookupCache = { armature: null, joints: [], bones: [], jointById: new Map(), boneById: new Map(), boneByPartId: new Map() };

  // Part controls
  function voxelModeParts() {
    const model = voxelModel();
    if (!Array.isArray(model.parts) || !model.parts.length) model.parts = defaultVoxelParts(model.width, model.height, model.depth, model.origin);
    return model.parts;
  }
  function voxelModePartById(partId) {
    return voxelModeParts().find(part => part.id === voxelModeCleanPartId(partId)) || null;
  }
  function voxelModeSelectedPart() {
    const model = voxelModel();
    const part = voxelModePartById(model.activePartId) || voxelModeParts()[0];
    model.activePartId = part.id;
    return part;
  }
  function voxelModePartVisible(partId) {
    const model = voxelModel();
    const clean = voxelModeCleanPartId(partId) || voxelModeParts()[0]?.id || "part-root";
    if (model.soloPartId && clean !== model.soloPartId) return false;
    return voxelModePartById(clean)?.visible !== false;
  }
  function voxelModePartOpacity(partId) {
    return Math.max(0.1, Math.min(Number(voxelModePartById(partId)?.opacity) || 1, 1));
  }
  function voxelModePartLocked(partId) {
    return voxelModePartById(partId)?.locked === true;
  }
  function activateVoxelModeTab(group, target, focus = false) {
    const tabs = Array.from(document.querySelectorAll(`[data-voxel-tab-group="${group}"]`));
    const panels = Array.from(document.querySelectorAll(`[data-voxel-tab-panel^="${group}:"]`));
    const selected = tabs.find(tab => tab.dataset.voxelTabTarget === target) || tabs[0];
    if (!selected) return;
    tabs.forEach(tab => {
      const active = tab === selected;
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
    });
    panels.forEach(panel => { panel.hidden = panel.dataset.voxelTabPanel !== `${group}:${selected.dataset.voxelTabTarget}`; });
    if (group === "rig") document.getElementById("voxel-pose-activate")?.setAttribute("aria-pressed", String(selected.dataset.voxelTabTarget === "pose"));
    if (group === "rig" && selected.dataset.voxelTabTarget === "pose") {
      prepareVoxelModePosePreview();
      drawVoxelModeSlice();
      drawVoxelModePreview();
    }
    if (group === "modifier") refreshVoxelModeModifierPreview();
    if (focus) selected.focus();
    scheduleVoxelModeCardLayout();
  }
  function voxelModePoseModeActive() {
    const tab = document.querySelector('[data-voxel-tab-group="rig"][data-voxel-tab-target="pose"]');
    const workspace = typeof voxelToolWorkspaceOverlay !== "undefined" && voxelToolWorkspaceOverlay && !voxelToolWorkspaceOverlay.hidden ? voxelToolWorkspaceOverlay.dataset.activeWorkspace : "";
    if (workspace && workspace !== "rigging" && workspace !== "animation") return false;
    const active = workspace === "animation" ? document.getElementById("voxel-animation-pose-toggle")?.getAttribute("aria-pressed") === "true" : tab?.getAttribute("aria-selected") === "true";
    return active && !voxelModeBoneEdit.active && !voxelModeBoneDraw.active && !voxelModeBindPaint.active && !voxelModeWeightPaint.active;
  }
  function setupVoxelModeTabs() {
    document.querySelectorAll(".voxel-tab-list").forEach(list => {
      if (list.dataset.ready === "1") return;
      list.dataset.ready = "1";
      const tabs = Array.from(list.querySelectorAll("[data-voxel-tab-group]"));
      tabs.forEach(tab => tab.addEventListener("click", () => activateVoxelModeTab(tab.dataset.voxelTabGroup, tab.dataset.voxelTabTarget)));
      list.addEventListener("keydown", event => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        const activeIndex = Math.max(0, tabs.findIndex(tab => tab.getAttribute("aria-selected") === "true"));
        const nextIndex = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (activeIndex + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
        activateVoxelModeTab(tabs[nextIndex].dataset.voxelTabGroup, tabs[nextIndex].dataset.voxelTabTarget, true);
      });
    });
    activateVoxelModeTab("settings", "paint");
    activateVoxelModeTab("selection", "edit");
    activateVoxelModeTab("rig", "parts");
    activateVoxelModeTab("modifier", "array");
  }
  function voxelModePartCubeCount(partId) {
    return voxelModeCounts().partCounts.get(partId) || 0;
  }
  function voxelModeUniquePartId(name = "part") {
    const base = voxelModeCleanPartId(name) || "part";
    const ids = new Set(voxelModeParts().map(part => part.id));
    if (!ids.has(base)) return base;
    let index = 2;
    while (ids.has(`${base}-${index}`)) index++;
    return `${base}-${index}`;
  }
  function voxelModePartChildren(partId) {
    return voxelModeParts().filter(part => part.parentId === partId);
  }
  function voxelModePartDescendants(partId) {
    const result = [];
    const visit = id => voxelModePartChildren(id).forEach(child => { result.push(child.id); visit(child.id); });
    visit(partId);
    return result;
  }
  function voxelModeNextBoneName() {
    if (!voxelModeArmatureBones().length) return "Bone 1";
    const base = "Bone";
    const names = new Set(voxelModeParts().map(part => part.name.toLowerCase()));
    let index = 1;
    while (names.has(`${base} ${index}`.toLowerCase())) index++;
    return `${base} ${index}`;
  }
  function voxelModeCreateJoint(point, parentId = "", rigHead = null) {
    const name = voxelModeNextBoneName();
    const part = { id: voxelModeUniquePartId(name), name, parentId, pivot: { x: point.x, y: point.y, z: point.z }, translation: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 }, visible: true, locked: false, rigBone: true, ...(rigHead ? { rigHead: { ...rigHead } } : {}) };
    voxelModeParts().push(part);
    voxelModel().activePartId = part.id;
    return part;
  }
  function voxelModeDistanceToSegment(point, start, end) {
    const vx = end.x - start.x;
    const vy = end.y - start.y;
    const vz = end.z - start.z;
    const length = vx * vx + vy * vy + vz * vz;
    if (length < 1e-8) return Math.hypot(point.x - start.x, point.y - start.y, point.z - start.z);
    const t = Math.max(0, Math.min(1, ((point.x - start.x) * vx + (point.y - start.y) * vy + (point.z - start.z) * vz) / length));
    return Math.hypot(point.x - (start.x + vx * t), point.y - (start.y + vy * t), point.z - (start.z + vz * t));
  }
  // Armature tools
  function voxelModeCacheArmatureLookup(armature) {
    const joints = Array.isArray(armature?.joints) ? armature.joints : [];
    const bones = Array.isArray(armature?.bones) ? armature.bones : [];
    voxelModeArmatureLookupCache = {
      armature,
      joints,
      bones,
      jointById: new Map(joints.map(joint => [joint.id, joint])),
      boneById: new Map(bones.map(bone => [bone.id, bone])),
      boneByPartId: new Map(bones.map(bone => [bone.partId, bone]))
    };
    return voxelModeArmatureLookupCache;
  }
  function voxelModeArmature() {
    const model = voxelModel();
    model.armature = normalizeVoxelArmature(model.armature, voxelModeParts(), model.width, model.height, model.depth, model.activePartId);
    voxelModeCacheArmatureLookup(model.armature);
    return model.armature;
  }
  function voxelModeArmatureLookup() {
    const armature = voxelModel().armature;
    if (voxelModeArmatureLookupCache.armature !== armature) return voxelModeCacheArmatureLookup(voxelModeArmature());
    return voxelModeArmatureLookupCache;
  }
  function voxelModeArmatureParts() {
    return voxelModeParts();
  }
  function voxelModeArmatureJoints() {
    return voxelModeArmatureLookup().joints;
  }
  function voxelModeArmatureBones() {
    return voxelModeArmatureLookup().bones;
  }
  function voxelModeBoneById(boneId) {
    const clean = voxelModeCleanArmatureId(boneId, "");
    return voxelModeArmatureLookup().boneById.get(clean) || null;
  }
  function voxelModeBoneByPartId(partId) {
    const clean = voxelModeCleanPartId(partId);
    return voxelModeArmatureLookup().boneByPartId.get(clean) || null;
  }
  function voxelModeSelectedBone() {
    const model = voxelModel();
    const armature = voxelModeArmature();
    const partBone = voxelModeBoneByPartId(model.activePartId);
    if (partBone) armature.activeBoneId = partBone.id;
    const bone = voxelModeBoneById(armature.activeBoneId) || armature.bones[0] || null;
    if (bone) {
      armature.activeBoneId = bone.id;
      model.activePartId = bone.partId;
    }
    return bone;
  }
  function voxelModeBoneJoint(jointId) {
    return voxelModeArmatureLookup().jointById.get(jointId) || null;
  }
  // Joint editing
  function voxelModeJointPart(jointId) {
    return voxelModeParts().find(part => `joint-${part.id}` === jointId) || null;
  }
  function voxelModeJointBones(jointId) {
    return voxelModeArmatureBones().filter(bone => bone.headJointId === jointId || bone.tailJointId === jointId);
  }
  function voxelModeSelectedJoint() {
    const armature = voxelModeArmature();
    const bone = voxelModeSelectedBone();
    const requested = voxelModeBoneJoint(armature.activeJointId);
    if (requested) return requested;
    const fallback = voxelModeBoneJoint(bone?.tailJointId) || voxelModeBoneJoint(bone?.headJointId) || armature.joints[0] || null;
    if (fallback) armature.activeJointId = fallback.id;
    return fallback;
  }
  function voxelModeJointLabel(jointId) {
    const bone = voxelModeSelectedBone();
    if (bone?.headJointId === jointId) return `${bone.name} head`;
    if (bone?.tailJointId === jointId) return `${bone.name} tail`;
    const linked = voxelModeJointBones(jointId)[0];
    return linked ? `${linked.name} joint` : "Joint";
  }
  function voxelModeSelectArmaturePoint(boneId = "", jointId = "") {
    const armature = voxelModeArmature();
    const bone = voxelModeBoneById(boneId) || voxelModeJointBones(jointId).find(item => item.tailJointId === jointId) || voxelModeJointBones(jointId)[0] || voxelModeSelectedBone();
    if (bone) {
      armature.activeBoneId = bone.id;
      voxelModel().activePartId = bone.partId;
    }
    if (voxelModeBoneJoint(jointId)) armature.activeJointId = jointId;
    else if (bone) armature.activeJointId = bone.tailJointId;
    renderVoxelModePartControls();
    drawVoxelModeSlice();
    drawVoxelModePreview();
  }
  function voxelModeJointBounds() {
    const model = voxelModel();
    return { min: -1, maxX: model.width + 1, maxY: model.height + 1, maxZ: model.depth + 1 };
  }
  function voxelModeSnapJointValue(value, mode = voxelModeBoneSnapSelect?.value || "none") {
    if (mode === "grid") return Math.round(value);
    if (mode === "center") return Math.floor(value) + 0.5;
    return Math.round(value * 100) / 100;
  }
  function voxelModeSnapJointPosition(position, mode = voxelModeBoneSnapSelect?.value || "none") {
    const bounds = voxelModeJointBounds();
    return {
      x: Math.max(bounds.min, Math.min(voxelModeSnapJointValue(position.x, mode), bounds.maxX)),
      y: Math.max(bounds.min, Math.min(voxelModeSnapJointValue(position.y, mode), bounds.maxY)),
      z: Math.max(bounds.min, Math.min(voxelModeSnapJointValue(position.z, mode), bounds.maxZ))
    };
  }
  function voxelModeSetJointPosition(jointId, position, options = {}) {
    const model = voxelModel();
    const armature = voxelModeArmature();
    const joint = voxelModeBoneJoint(jointId);
    if (!joint) return false;
    const next = options.snap === false ? voxelModeSnapJointPosition(position, "none") : voxelModeSnapJointPosition(position, options.snapMode);
    const changed = Math.hypot(next.x - joint.position.x, next.y - joint.position.y, next.z - joint.position.z) > 0.0001;
    if (!changed) return false;
    const part = voxelModeJointPart(jointId);
    if (part) part.pivot = { ...next };
    joint.position = { ...next };
    armature.activeJointId = jointId;
    model.armature = normalizeVoxelArmature(armature, voxelModeParts(), model.width, model.height, model.depth, model.activePartId);
    invalidateVoxelModeBoneMatrices(true);
    voxelModePreviewDirty = true;
    model.armature.activeJointId = jointId;
    return true;
  }
  function updateVoxelModeJointEditor() {
    const armature = voxelModeArmature();
    const bone = voxelModeSelectedBone();
    const joint = voxelModeSelectedJoint();
    const bounds = voxelModeJointBounds();
    [[voxelModeJointXInput, joint?.position.x, bounds.maxX], [voxelModeJointYInput, joint?.position.y, bounds.maxY], [voxelModeJointZInput, joint?.position.z, bounds.maxZ]].forEach(([input, value, max]) => {
      if (!input) return;
      input.disabled = !joint;
      input.max = String(max);
      if (joint) input.value = String(Number(Number(value).toFixed(3)));
    });
    if (voxelModeJointStatus) voxelModeJointStatus.textContent = joint ? `${voxelModeJointLabel(joint.id)} · X ${Number(joint.position.x.toFixed(3))}, Y ${Number(joint.position.y.toFixed(3))}, Z ${Number(joint.position.z.toFixed(3))}` : "Select a bone point to edit it.";
    if (voxelModeBoneParentSelect) {
      voxelModeBoneParentSelect.innerHTML = bone?.parentBoneId ? "" : '<option value="">No Parent</option>';
      const descendants = bone ? new Set(voxelModePartDescendants(bone.partId)) : new Set();
      voxelModeArmatureBones().forEach(candidate => {
        if (!bone || candidate.id === bone.id || descendants.has(candidate.partId)) return;
        const option = document.createElement("option");
        option.value = candidate.id;
        option.textContent = candidate.name;
        voxelModeBoneParentSelect.appendChild(option);
      });
      voxelModeBoneParentSelect.value = bone?.parentBoneId || "";
      voxelModeBoneParentSelect.disabled = !bone || !bone.parentBoneId;
    }
    const editableBone = Boolean(bone);
    const editableChild = Boolean(bone?.parentBoneId);
    if (voxelModeBoneAddBtn) voxelModeBoneAddBtn.disabled = !editableBone;
    if (voxelModeBoneExtrudeBtn) voxelModeBoneExtrudeBtn.disabled = !editableBone;
    if (voxelModeBoneInsertBtn) voxelModeBoneInsertBtn.disabled = !editableChild;
    if (voxelModeBoneDissolveBtn) voxelModeBoneDissolveBtn.disabled = !editableChild;
  }
  function readVoxelModeJointFields() {
    const joint = voxelModeSelectedJoint();
    if (!joint) return;
    const before = cloneVoxelModeModel();
    const changed = voxelModeSetJointPosition(joint.id, { x: Number(voxelModeJointXInput?.value), y: Number(voxelModeJointYInput?.value), z: Number(voxelModeJointZInput?.value) }, { snapMode: "none" });
    if (!changed) return updateVoxelModeJointEditor();
    pushVoxelModeSnapshotHistory(before);
    renderVoxelMode();
    saveLocal();
    setStatus(`Moved ${voxelModeJointLabel(joint.id)} to the entered coordinates.`);
  }
  function reparentVoxelModeBone() {
    const bone = voxelModeSelectedBone();
    const part = voxelModePartById(bone?.partId);
    if (!bone || !part || !bone.parentBoneId) return;
    const parentBone = voxelModeBoneById(voxelModeBoneParentSelect?.value);
    const parentId = parentBone?.partId || "";
    if (!parentId || parentId === part.id || voxelModePartDescendants(part.id).includes(parentId)) return updateVoxelModeJointEditor();
    if (part.parentId === parentId) return;
    const before = cloneVoxelModeModel();
    part.parentId = parentId;
    const model = voxelModel();
    model.armature = normalizeVoxelArmature(model.armature, voxelModeParts(), model.width, model.height, model.depth, part.id);
    invalidateVoxelModeBoneMatrices(true);
    voxelModePreviewDirty = true;
    const nextBone = voxelModeBoneByPartId(part.id);
    if (nextBone) {
      model.armature.activeBoneId = nextBone.id;
      model.armature.activeJointId = nextBone.tailJointId;
    }
    pushVoxelModeSnapshotHistory(before);
    renderVoxelMode();
    saveLocal();
    setStatus(`Reparented ${part.name} to ${voxelModePartById(parentId)?.name || "the selected parent"}.`);
  }
  function addVoxelModeBone() {
    const count = voxelModeArmatureBones().length;
    extrudeVoxelModeBone();
    const bone = voxelModeSelectedBone();
    if (voxelModeArmatureBones().length > count && bone) setStatus(`Added ${bone.name}. Drag its tail to place the new bone.`);
  }
  function extrudeVoxelModeBone() {
    const bone = voxelModeSelectedBone();
    if (!bone) return setStatus("Select a bone before extruding.");
    const head = voxelModeBoneJoint(bone.headJointId)?.position;
    const tail = voxelModeBoneJoint(bone.tailJointId)?.position;
    if (!head || !tail) return;
    const before = cloneVoxelModeModel();
    let dx = tail.x - head.x;
    let dy = tail.y - head.y;
    let dz = tail.z - head.z;
    let length = Math.hypot(dx, dy, dz);
    if (length < 0.001) { dx = 0; dy = 1; dz = 0; length = 1; }
    const distance = Math.max(1, Math.min(length, 4));
    const point = voxelModeSnapJointPosition({ x: tail.x + dx / length * distance, y: tail.y + dy / length * distance, z: tail.z + dz / length * distance });
    const part = voxelModeCreateJoint(point, bone.partId);
    const model = voxelModel();
    model.armature = normalizeVoxelArmature(model.armature, voxelModeParts(), model.width, model.height, model.depth, part.id);
    invalidateVoxelModeBoneMatrices(true);
    voxelModePreviewDirty = true;
    const nextBone = voxelModeBoneByPartId(part.id);
    if (nextBone) {
      model.armature.activeBoneId = nextBone.id;
      model.armature.activeJointId = nextBone.tailJointId;
    }
    pushVoxelModeSnapshotHistory(before);
    renderVoxelMode();
    saveLocal();
    setStatus(`Extruded ${part.name}. Drag its tail to refine the new bone.`);
  }
  function beginVoxelModeBoneExtrude() {
    const bone = voxelModeSelectedBone(), joint = voxelModeSelectedJoint(); if (!bone || !joint) return setStatus("Select a bone endpoint before extruding.");
    Object.assign(voxelModeBoneDraw, { active: true, startPoint: { ...joint.position }, startJointId: joint.id, currentPartId: bone.tailJointId === joint.id ? bone.partId : "", hoverPoint: null }); voxelModeBoneEdit.active = voxelModeBindPaint.active = voxelModeWeightPaint.active = false;
    voxelModel().rigVisible = true; voxelModel().rigPreview = false; activateVoxelModeTab("rig", "bones"); updateVoxelModeBoneControls(); drawVoxelModePreview(); voxelModePreviewCanvas?.focus();
    setStatus(bone.tailJointId === joint.id ? `Extrude from ${bone.name}'s tail: click the new endpoint.` : `Extrude from ${bone.name}'s head: click the new endpoint.`);
  }
  function insertVoxelModeBoneJoint() {
    const bone = voxelModeSelectedBone();
    const part = voxelModePartById(bone?.partId);
    const parent = voxelModePartById(part?.parentId);
    const head = voxelModeBoneJoint(bone?.headJointId)?.position;
    const tail = voxelModeBoneJoint(bone?.tailJointId)?.position;
    if (!bone?.parentBoneId || !part || !parent || !head || !tail) return setStatus("Select a non-root bone before inserting a joint.");
    const before = cloneVoxelModeModel();
    const midpoint = voxelModeSnapJointPosition({ x: (head.x + tail.x) / 2, y: (head.y + tail.y) / 2, z: (head.z + tail.z) / 2 });
    const inserted = voxelModeCreateJoint(midpoint, parent.id);
    part.parentId = inserted.id;
    const model = voxelModel();
    model.activePartId = inserted.id;
    model.armature = normalizeVoxelArmature(model.armature, voxelModeParts(), model.width, model.height, model.depth, inserted.id);
    invalidateVoxelModeBoneMatrices(true);
    voxelModePreviewDirty = true;
    const insertedBone = voxelModeBoneByPartId(inserted.id);
    if (insertedBone) {
      model.armature.activeBoneId = insertedBone.id;
      model.armature.activeJointId = insertedBone.tailJointId;
    }
    pushVoxelModeSnapshotHistory(before);
    renderVoxelMode();
    saveLocal();
    setStatus(`Inserted ${inserted.name} between ${parent.name} and ${part.name}.`);
  }
  function dissolveVoxelModeBone() {
    const bone = voxelModeSelectedBone();
    if (!bone?.parentBoneId) return setStatus("The root bone cannot be dissolved.");
    voxelModel().activePartId = bone.partId;
    deleteVoxelModePart();
  }
  function toggleVoxelModeBoneEdit(force = null) {
    voxelModeBoneEdit.active = force == null ? !voxelModeBoneEdit.active : force === true;
    const model = voxelModel();
    if (voxelModeBoneEdit.active) {
      if (voxelModeBoneDraw.active) finishVoxelModeBoneChain(true);
      voxelModeBindPaint.active = false;
      voxelModeWeightPaint.active = false;
      activateVoxelModeTab("rig", "bones");
      model.rigVisible = true;
      model.rigPreview = false;
      if (voxelModeRigShowInput) voxelModeRigShowInput.checked = true;
      if (voxelModeRigPreviewInput) voxelModeRigPreviewInput.checked = false;
      const bone = voxelModeSelectedBone();
      if (bone && !voxelModeBoneJoint(model.armature.activeJointId)) model.armature.activeJointId = bone.tailJointId;
      setStatus("Bone Edit Mode is on. Click and drag a joint, or use the exact edit controls.");
      voxelModePreviewCanvas?.focus();
    } else setStatus("Bone Edit Mode turned off.");
    updateVoxelModeBoneControls();
    renderVoxelModePartControls();
    drawVoxelModePreview();
    saveLocal();
  }
  function voxelModeProjectedWorldPoint(point, model = voxelModel()) {
    const { yaw, pitch } = voxelModeCameraAngles(model);
    const bounds = voxelModePreviewCornerBounds(model, yaw, pitch);
    const transform = voxelModePreviewTransform(bounds, model);
    return voxelModeScreenPoints([voxelModeIsoPoint(point.x, point.y, point.z, model, 24, 13, 17, yaw)], transform)[0];
  }
  function voxelModePoseDragDelta(interaction, event) {
    const point = voxelModePreviewPoint(event);
    const dx = point.x - interaction.startX;
    const dy = point.y - interaction.startY;
    let delta = { x: 0, y: 0, z: 0 };
    if (interaction.axis === "view") {
      const determinant = interaction.rightScreen.x * interaction.upScreen.y - interaction.rightScreen.y * interaction.upScreen.x;
      if (Math.abs(determinant) > 0.0001) {
        const rightAmount = (dx * interaction.upScreen.y - dy * interaction.upScreen.x) / determinant;
        const upAmount = (interaction.rightScreen.x * dy - interaction.rightScreen.y * dx) / determinant;
        delta = {
          x: interaction.right.x * rightAmount + interaction.up.x * upAmount,
          y: interaction.right.y * rightAmount + interaction.up.y * upAmount,
          z: interaction.right.z * rightAmount + interaction.up.z * upAmount
        };
      }
    } else {
      const screen = interaction.axisScreen;
      const squared = screen.x * screen.x + screen.y * screen.y;
      const amount = squared > 0.01 ? (dx * screen.x + dy * screen.y) / squared : 0;
      delta = { x: interaction.axisVector.x * amount, y: interaction.axisVector.y * amount, z: interaction.axisVector.z * amount };
    }
    return delta;
  }
  function voxelModeJointDragPosition(interaction, event) {
    const delta = voxelModePoseDragDelta(interaction, event);
    const snapMode = event.altKey ? "none" : event.ctrlKey || event.metaKey ? "grid" : voxelModeBoneSnapSelect?.value || "none";
    return voxelModeSnapJointPosition({ x: interaction.startPosition.x + delta.x, y: interaction.startPosition.y + delta.y, z: interaction.startPosition.z + delta.z }, snapMode);
  }
  function voxelModePoseDragFrame(position, event, axis = "view") {
    const model = voxelModel();
    const { yaw, pitch } = voxelModeCameraAngles(model);
    const right = { x: Math.cos(yaw), y: 0, z: -Math.sin(yaw) };
    const up = { x: -Math.sin(yaw) * Math.sin(pitch), y: Math.cos(pitch), z: -Math.cos(yaw) * Math.sin(pitch) };
    const axisVector = axis === "x" ? { x: 1, y: 0, z: 0 } : axis === "y" ? { x: 0, y: 1, z: 0 } : { x: 0, y: 0, z: 1 };
    const originScreen = voxelModeProjectedWorldPoint(position, model);
    const projectVector = vector => {
      const point = voxelModeProjectedWorldPoint({ x: position.x + vector.x, y: position.y + vector.y, z: position.z + vector.z }, model);
      return { x: point.x - originScreen.x, y: point.y - originScreen.y };
    };
    const pointer = voxelModePreviewPoint(event);
    return {
      pointerId: event.pointerId,
      startX: pointer.x,
      startY: pointer.y,
      startPosition: { ...position },
      axis,
      axisVector,
      axisScreen: projectVector(axisVector),
      right,
      up,
      rightScreen: projectVector(right),
      upScreen: projectVector(up),
      moved: false
    };
  }
  function voxelModeBoneDragInteraction(handle, event) {
    const joint = voxelModeBoneJoint(handle.jointId);
    if (!joint) return null;
    const axis = ["x", "y", "z"].includes(voxelModeBoneMoveAxisSelect?.value) ? voxelModeBoneMoveAxisSelect.value : "view";
    return { ...voxelModePoseDragFrame(joint.position, event, axis), mode: "bone-joint", jointId: joint.id, before: cloneVoxelModeModel() };
  }
  function voxelModeArmatureSegments(bones = voxelModeArmatureBones()) {
    const jointById = new Map(voxelModeArmatureJoints().map(joint => [joint.id, joint]));
    return bones.flatMap(bone => {
      const head = jointById.get(bone.headJointId)?.position;
      const tail = jointById.get(bone.tailJointId)?.position;
      if (!head || !tail) return [];
      return [{ boneId: bone.id, partId: bone.partId, childId: bone.partId, start: head, end: tail, length: Math.hypot(tail.x - head.x, tail.y - head.y, tail.z - head.z) }];
    });
  }
  function voxelModeArmatureReport() {
    const parts = voxelModeArmatureParts();
    const bones = voxelModeArmatureBones();
    const joints = voxelModeArmatureJoints();
    const boneIds = new Set(bones.map(bone => bone.id));
    const roots = bones.filter(bone => !boneIds.has(bone.parentBoneId));
    const cycleBones = [];
    bones.forEach(bone => {
      const seen = new Set([bone.id]);
      let parentId = bone.parentBoneId;
      while (parentId) {
        if (seen.has(parentId)) { cycleBones.push(bone); break; }
        seen.add(parentId);
        parentId = voxelModeBoneById(parentId)?.parentBoneId || "";
      }
    });
    const segments = voxelModeArmatureSegments(bones);
    const duplicateNames = [];
    const nameCounts = new Map();
    bones.forEach(bone => {
      const key = bone.name.trim().toLowerCase();
      nameCounts.set(key, (nameCounts.get(key) || 0) + 1);
    });
    nameCounts.forEach((count, name) => { if (count > 1) duplicateNames.push(name); });
    const zeroLengthSegments = segments.filter(segment => segment.length < 0.001);
    let hiddenAssignments = 0;
    let nonDeformAssignments = 0;
    const boundBones = new Set();
    const counts = voxelModeCounts();
    counts.boneCounts.forEach((count, boneId) => {
      if (!boneIds.has(boneId)) hiddenAssignments += count;
      else {
        boundBones.add(boneId);
        if (voxelModeBoneById(boneId)?.deform === false) nonDeformAssignments += count;
      }
    });
    const unusedBones = bones.filter(bone => !boundBones.has(bone.id));
    const warnings = [];
    if (!voxelModeMap().size) warnings.push("The model has no voxels.");
    if (!bones.length) warnings.push("Draw Bone 1 by placing its head and tail.");
    else if (bones.length < 2) warnings.push("Add at least one child joint for a useful armature.");
    if (roots.length > 1) warnings.push(`${roots.length} root bones will share one export root.`);
    if (cycleBones.length) warnings.push(`${cycleBones.length} bone parent link${cycleBones.length === 1 ? " creates" : "s create"} a cycle.`);
    if (hiddenAssignments) warnings.push(`${hiddenAssignments} voxel${hiddenAssignments === 1 ? " is" : "s are"} assigned to a missing bone and will use the root bone.`);
    if (nonDeformAssignments) warnings.push(`${nonDeformAssignments} voxel${nonDeformAssignments === 1 ? " is" : "s are"} assigned to a non-deforming bone.`);
    if (zeroLengthSegments.length) warnings.push(`${zeroLengthSegments.length} bone segment${zeroLengthSegments.length === 1 ? " has" : "s have"} zero length.`);
    if (duplicateNames.length) warnings.push("Duplicate bone names will be made unique during export.");
    return { parts, bones, joints, roots, segments, cycleParts: cycleBones, cycleBones, hiddenAssignments, nonDeformAssignments, unusedParts: unusedBones, unusedBones, zeroLengthSegments, duplicateNames, warnings, ready: voxelModeMap().size > 0 && bones.length > 0 && !zeroLengthSegments.length && !cycleBones.length && !nonDeformAssignments };
  }
  function updateVoxelModeArmatureSummary() {
    if (!voxelModeArmatureSummary) return;
    const report = voxelModeArmatureReport();
    const warningText = report.warnings.length ? `${report.warnings.length} warning${report.warnings.length === 1 ? "" : "s"}` : "No issues";
    voxelModeArmatureSummary.textContent = `${report.bones.length} bone${report.bones.length === 1 ? "" : "s"} · ${report.joints.length} joint${report.joints.length === 1 ? "" : "s"} · ${warningText}`;
    voxelModeArmatureSummary.classList.toggle("has-warning", report.warnings.length > 0);
    voxelModeArmatureSummary.classList.toggle("is-ready", report.ready && !report.warnings.length);
  }
  function renderVoxelModeBoneList() {
    if (!voxelModeBoneList) return;
    const armature = voxelModeArmature();
    const active = voxelModeSelectedBone();
    const boneById = new Map(armature.bones.map(bone => [bone.id, bone]));
    PixelBugListboxAccess.reset(voxelModeBoneList);
    armature.bones.forEach((bone, index) => {
      const button = document.createElement("button");
      const count = voxelModeCounts().boneCounts.get(bone.id) || 0;
      const parent = boneById.get(bone.parentBoneId);
      button.type = "button";
      button.className = `voxel-bone-item${bone.id === active?.id ? " active" : ""}`;
      button.dataset.boneId = bone.id;
      button.setAttribute("aria-label", `${bone.name}, ${count} bound voxel${count === 1 ? "" : "s"}${parent ? `, child of ${parent.name}` : ", root bone"}`);
      button.innerHTML = `<span>${escapeHtml(bone.name)}</span><small>${count} bound${parent ? ` · child of ${escapeHtml(parent.name)}` : " · root"}</small>`;
      button.onclick = () => {
        armature.activeBoneId = bone.id;
        armature.activeJointId = bone.tailJointId;
        voxelModel().activePartId = bone.partId;
        renderVoxelModePartControls();
        drawVoxelModeSlice();
        drawVoxelModePreview();
        saveLocal();
      };
      PixelBugListboxAccess.append(voxelModeBoneList, button, `voxel-bone-option-${index}`, bone.id === active?.id);
    });
    if (voxelModeBoneNameInput && active) voxelModeBoneNameInput.value = active.name;
    if (voxelModeBoneRollInput) voxelModeBoneRollInput.value = String(Number(active?.roll || 0));
    if (voxelModeBoneDeformInput) voxelModeBoneDeformInput.checked = active?.deform !== false;
    if (voxelModeBoneRadiusInput && active) voxelModeBoneRadiusInput.value = String(Number(active.bindRadius || 1.5));
    if (voxelModeBindingViewInput) voxelModeBindingViewInput.checked = voxelModel().bindingView === true;
    updateVoxelModeJointEditor();
  }
  function autoBindVoxelModeArmature() {
    const segments = voxelModeArmatureSegments().filter(segment => segment.length >= 0.001);
    if (!segments.length) return setStatus("Draw at least one bone segment before using Auto Bind.");
    const before = cloneVoxelModeModel();
    let changed = 0;
    let skipped = 0;
    voxelModeMap().forEach(cube => {
      if (voxelModePartLocked(cube.partId)) { skipped++; return; }
      const center = { x: cube.x + 0.5, y: cube.y + 0.5, z: cube.z + 0.5 };
      let nearest = segments[0];
      let nearestDistance = voxelModeDistanceToSegment(center, nearest.start, nearest.end);
      for (let index = 1; index < segments.length; index++) {
        const distance = voxelModeDistanceToSegment(center, segments[index].start, segments[index].end);
        if (distance < nearestDistance) { nearest = segments[index]; nearestDistance = distance; }
      }
      if (cube.boneId !== nearest.boneId || cube.weights?.length) { cube.boneId = nearest.boneId; delete cube.weights; changed++; }
    });
    if (!changed) return setStatus(skipped ? `Armature binding is already current. ${skipped} locked voxel${skipped === 1 ? " was" : "s were"} left unchanged.` : "Armature binding is already current.");
    invalidateVoxelModePreviewBlocks();
    syncVoxelModelFromMap();
    pushVoxelModeSnapshotHistory(before);
    renderVoxelMode();
    saveLocal();
    setStatus(`Auto Bind reassigned ${changed} voxel${changed === 1 ? "" : "s"} to the nearest bone segment${skipped ? ` and left ${skipped} locked voxel${skipped === 1 ? "" : "s"} unchanged` : ""}.`);
  }
  function validateVoxelModeArmature() {
    const report = voxelModeArmatureReport();
    if (!report.warnings.length) return setStatus(`Armature check passed: ${report.bones.length} bones, ${report.joints.length} joints, and ${voxelModeMap().size} weighted voxels are ready for Blender scene script export.`);
    setStatus(`Armature check: ${report.warnings.join(" ")}`);
  }
  function bindVoxelModeBoneSegment(start, end, partId) {
    if (voxelModeBoneBindInput?.checked === false) return 0;
    const bone = voxelModeBoneByPartId(partId);
    if (!bone) return 0;
    const radius = Math.max(0.5, Math.min(Number(voxelModeBoneRadiusInput?.value) || bone.bindRadius || 1.5, 12));
    bone.bindRadius = radius;
    let count = 0;
    voxelModeMap().forEach(cube => {
      if (voxelModePartLocked(cube.partId)) return;
      const center = { x: cube.x + 0.5, y: cube.y + 0.5, z: cube.z + 0.5 };
      if (voxelModeDistanceToSegment(center, start, end) > radius) return;
      if (cube.boneId !== bone.id || cube.weights?.length) { cube.boneId = bone.id; delete cube.weights; count++; }
    });
    return count;
  }
  function voxelModeBonePointFromHit(hit) {
    if (!hit) return null;
    if (hit.type === "rig-joint") return { ...hit.handle.world };
    if (hit.type === "plane") {
      const coord = voxelModeCoordFromCell(hit.cell.col, hit.cell.row);
      return coord ? { x: coord.x + 0.5, y: coord.y + 0.5, z: coord.z + 0.5 } : null;
    }
    if (hit.type !== "face") return null;
    const cube = hit.face.cube;
    const center = { x: cube.x + 0.5, y: cube.y + 0.5, z: cube.z + 0.5 };
    if (voxelModeBoneCentersInput?.checked !== false) return center;
    const normal = hit.face.editNormal || voxelModeFaceNormal(hit.face.faceName);
    return { x: center.x + normal.x * 0.5, y: center.y + normal.y * 0.5, z: center.z + normal.z * 0.5 };
  }
  function updateVoxelModeBindControls() {
    const active = voxelModeBindPaint.active;
    if (voxelModeBindPaintBtn) {
      voxelModeBindPaintBtn.classList.toggle("active", active);
      voxelModeBindPaintBtn.setAttribute("aria-pressed", String(active));
      voxelModeBindPaintBtn.textContent = active ? "Painting Bind" : "Paint Bind";
    }
    voxelModePreviewCanvas?.classList.toggle("is-binding-voxels", active);
    voxelModeStage?.classList.toggle("is-binding-voxels", active);
    if (active && voxelModeBoneStatus) voxelModeBoneStatus.textContent = "Click or drag across voxels to bind them to the selected bone. Right-click binds them to Root.";
  }
  function toggleVoxelModeBindPaint() {
    voxelModeBindPaint.active = !voxelModeBindPaint.active;
    const model = voxelModel();
    if (voxelModeBindPaint.active) {
      if (voxelModeBoneDraw.active) finishVoxelModeBoneChain(true);
      voxelModeWeightPaint.active = false;
      voxelModeBoneEdit.active = false;
      activateVoxelModeTab("rig", "bones");
      model.bindingView = true;
      model.rigVisible = true;
      renderVoxelModePartControls();
      setStatus("Bind painting is on. Choose a bone, then paint its voxel assignment in the 3D view.");
      voxelModePreviewCanvas?.focus();
    } else setStatus("Bind painting turned off.");
    updateVoxelModeBindControls();
    drawVoxelModePreview();
    saveLocal();
  }
  function setVoxelModeBindingView(enabled) {
    voxelModel().bindingView = enabled === true;
    invalidateVoxelModePreviewBlocks();
    drawVoxelModePreview();
    saveLocal();
    setStatus(enabled ? "Bone weight view is visible." : "Model colors are visible.");
  }
  function updateVoxelModeWeightControls() {
    if (voxelModeWeightPaintBtn) { voxelModeWeightPaintBtn.classList.toggle("active", voxelModeWeightPaint.active); voxelModeWeightPaintBtn.setAttribute("aria-pressed", String(voxelModeWeightPaint.active)); voxelModeWeightPaintBtn.textContent = voxelModeWeightPaint.active ? "Painting Weight" : "Weight Paint"; voxelModeWeightPaintBtn.disabled = !voxelModeSelectedBone(); }
    if (voxelModeWeightValueOutput) voxelModeWeightValueOutput.value = `${Math.round(Number(voxelModeWeightValueInput?.value) || 0)}%`;
    if (voxelModeWeightStrengthOutput) voxelModeWeightStrengthOutput.value = `${Math.round(Number(voxelModeWeightStrengthInput?.value) || 0)}%`; voxelModePreviewCanvas?.classList.toggle("is-weighting-voxels", voxelModeWeightPaint.active); voxelModeStage?.classList.toggle("is-weighting-voxels", voxelModeWeightPaint.active);
  }
  function toggleVoxelModeWeightPaint() {
    if (!voxelModeWeightPaint.active && !voxelModeSelectedBone()) return setStatus("Draw and select a bone before using Weight Paint.");
    voxelModeWeightPaint.active = !voxelModeWeightPaint.active; const model = voxelModel();
    if (voxelModeWeightPaint.active) { if (voxelModeBoneDraw.active) finishVoxelModeBoneChain(true); voxelModeBoneEdit.active = false; voxelModeBindPaint.active = false; model.deformationMode = "smooth"; model.bindingView = true; model.rigVisible = model.rigPreview = true; if (voxelModeRigPreviewInput) voxelModeRigPreviewInput.checked = true; activateVoxelModeTab("rig", "bones"); setStatus("Weight Paint is on. Weight × Strength is the painted bone influence; right drag restores automatic influence."); voxelModePreviewCanvas?.focus(); } else setStatus("Weight Paint turned off.");
    renderVoxelModePartControls(); updateVoxelModeBoneControls(); updateVoxelModeWeightControls(); drawVoxelModePreview(); saveLocal();
  }
  function applyVoxelModeWeightPaint(hit, clear = false) {
    if (hit?.type !== "face") return false; const stored = voxelModeMap().get(voxelModeKey(hit.face.cube.x, hit.face.cube.y, hit.face.cube.z)); const bone = voxelModeSelectedBone(); if (!stored || !bone) return false;
    const valid = new Set(voxelModeArmatureBones().filter(item => item.deform !== false).map(item => item.id)); const weight = Math.max(0, Math.min(Number(voxelModeWeightValueInput?.value) || 0, 100)) / 100; const strength = Math.max(0.05, Math.min(Number(voxelModeWeightStrengthInput?.value) || 50, 100) / 100); const target = weight * strength; let changed = false;
    (VoxelWeighting?.brushCoords(stored, voxelModeWeightBrushInput?.value) || [stored]).forEach(point => { const cube = voxelModeMap().get(voxelModeKey(point.x, point.y, point.z)); if (!cube || voxelModePartLocked(cube.partId)) return; const previous = VoxelWeighting?.manual(cube.weights, valid) || []; const next = clear ? [] : VoxelWeighting.paint(previous, bone.id, target, 1, voxelModePointInfluences(voxelModeCubeCenter(cube)), valid); if (VoxelWeighting?.equal(previous, next)) return; voxelModeRememberBefore(voxelModeKey(cube.x, cube.y, cube.z)); if (next.length) { cube.weights = next; cube.boneId = next[0].boneId; } else delete cube.weights; markVoxelModeChunkDirty(cube.x, cube.y, cube.z); changed = true; });
    if (changed) { voxelModeStrokeChanged = true; syncVoxelModelFromMap(); drawVoxelModeSliceChanges(); renderVoxelModeBoneList(); drawVoxelModePreview(); } return changed;
  }
  function clearVoxelModePaintedWeights() {
    const cubes = voxelModeSelectedCubes(); const targets = cubes.length ? cubes : voxelModeSortedCubes(); if (!targets.some(cube => cube.weights?.length)) return setStatus("There are no painted weights to clear here."); const before = cloneVoxelModeModel(); let count = 0; targets.forEach(cube => { const stored = voxelModeMap().get(voxelModeKey(cube.x, cube.y, cube.z)); if (stored?.weights?.length) { delete stored.weights; count++; markVoxelModeChunkDirty(stored.x, stored.y, stored.z); } }); syncVoxelModelFromMap(); pushVoxelModeSnapshotHistory(before); renderVoxelMode(); saveLocal(); setStatus(`Cleared painted weights from ${count} voxel${count === 1 ? "" : "s"}; automatic influence is active again.`);
  }
  function applyVoxelModeBindingPaint(hit, rootOverride = false) {
    if (hit?.type !== "face") return false;
    const hitCube = hit.face.cube;
    const stored = voxelModeMap().get(voxelModeKey(hitCube.x, hitCube.y, hitCube.z));
    if (!stored || voxelModePartLocked(stored.partId)) return false;
    const target = rootOverride ? voxelModeArmatureBones()[0] : voxelModeSelectedBone();
    if (!target || stored.boneId === target.id && !stored.weights?.length) return false;
    voxelModeRememberBefore(voxelModeKey(stored.x, stored.y, stored.z));
    stored.boneId = target.id;
    delete stored.weights;
    markVoxelModeChunkDirty(stored.x, stored.y, stored.z);
    voxelModeStrokeChanged = true;
    syncVoxelModelFromMap();
    drawVoxelModeSliceChanges();
    renderVoxelModeBoneList();
    drawVoxelModePreview();
    return true;
  }
  function voxelModeReadBoneFields() {
    const bone = voxelModeSelectedBone();
    if (!bone) return;
    const before = cloneVoxelModeModel();
    const part = voxelModePartById(bone.partId);
    const name = voxelModeCleanPartName(voxelModeBoneNameInput?.value, bone.name || "Bone");
    if (part) part.name = name;
    bone.name = name;
    bone.roll = Math.max(-360, Math.min(Number(voxelModeBoneRollInput?.value) || 0, 360));
    bone.deform = voxelModeBoneDeformInput?.checked !== false;
    bone.bindRadius = Math.max(0.25, Math.min(Number(voxelModeBoneRadiusInput?.value) || bone.bindRadius || 1.5, 12));
    invalidateVoxelModeBoneMatrices(true);
    voxelModePreviewDirty = true;
    pushVoxelModeSnapshotHistory(before);
    renderVoxelModePartControls();
    drawVoxelModePreview();
    saveLocal();
  }
  function updateVoxelModeBoneControls() {
    const drawing = voxelModeBoneDraw.active;
    const editing = voxelModeBoneEdit.active;
    const current = voxelModePartById(voxelModeBoneDraw.currentPartId);
    const staged = voxelModeBoneDraw.startPoint;
    const drawHint = current ? `Extrude from ${current.name}'s tail. Click to place the next bone end.` : staged ? !voxelModeArmatureBones().length ? "Bone 1 head placed. Click to place its tail." : "Bone endpoint selected. Click to extrude a connected bone." : !voxelModeArmatureBones().length ? "Click to place Bone 1's head, then click again to place its tail." : "Click a bone endpoint to extrude, or click the model to start a separate bone.";
    const editHint = "Edit Joints: click a joint to select it. Drag to move it; Shift-drag empty space orbits the camera.";
    if (voxelModeBoneDrawBtn) {
      voxelModeBoneDrawBtn.classList.toggle("active", drawing);
      voxelModeBoneDrawBtn.setAttribute("aria-pressed", String(drawing));
      voxelModeBoneDrawBtn.setAttribute("aria-label", drawing ? "Stop drawing bones" : "Draw bones in the 3D view");
      voxelModeBoneDrawBtn.textContent = drawing ? "Drawing Bones" : "Draw Bones";
    }
    if (voxelModeBoneEditBtn) {
      voxelModeBoneEditBtn.classList.toggle("active", editing);
      voxelModeBoneEditBtn.setAttribute("aria-pressed", String(editing));
      voxelModeBoneEditBtn.textContent = editing ? "Editing Joints" : "Edit Joints";
    }
    if (voxelModeBoneFinishBtn) voxelModeBoneFinishBtn.disabled = !drawing;
    voxelModePreviewCanvas?.classList.toggle("is-drawing-bones", drawing);
    voxelModePreviewCanvas?.classList.toggle("is-editing-bones", editing);
    voxelModeStage?.classList.toggle("is-drawing-bones", drawing);
    voxelModeStage?.classList.toggle("is-editing-bones", editing);
    voxelModeToolsCard?.classList.toggle("is-bone-mode", drawing || editing || voxelModeBindPaint.active || voxelModeWeightPaint.active);
    if (voxelModeBoneMode) voxelModeBoneMode.hidden = !drawing && !editing;
    if (voxelModeBoneModeTitle) voxelModeBoneModeTitle.textContent = editing ? "Editing Joints" : "Drawing Bones";
    if (voxelModeActiveBadge) {
      voxelModeActiveBadge.hidden = !drawing && !editing;
      voxelModeActiveBadge.textContent = editing ? "Editing Joints" : "Drawing Bones";
    }
    if (voxelModeBoneModeHint) voxelModeBoneModeHint.textContent = editing ? editHint : drawHint;
    if (voxelModeBoneStatus && !voxelModeBindPaint.active && !voxelModeWeightPaint.active) voxelModeBoneStatus.textContent = editing ? editHint : drawing ? drawHint : "Draw Bones and Edit Joints are off.";
    if (voxelModeToolStatus) voxelModeToolStatus.textContent = editing ? "Editing Joints" : drawing ? "Drawing Bones" : voxelModeBindPaint.active ? "Painting Bind" : voxelModeWeightPaint.active ? "Painting Weight" : document.querySelector(`.voxel-tool-btn[data-voxel-tool="${voxelModel().tool}"]`)?.textContent?.trim() || "Tool";
    updateVoxelModeBindControls();
    updateVoxelModeWeightControls();
    updateVoxelModeJointEditor();
    updateVoxelModeToolButtons();
  }
  function clearVoxelModeBoneDrawAnchor() { Object.assign(voxelModeBoneDraw, { currentPartId: "", startPoint: null, startJointId: "", hoverPoint: null }); }
  function finishVoxelModeBoneChain(disable = false) {
    clearVoxelModeBoneDrawAnchor(); if (disable) voxelModeBoneDraw.active = false; updateVoxelModeBoneControls(); drawVoxelModePreview();
    setStatus(disable ? "Draw Bones turned off." : "Bone chain finished. Click a bone endpoint to extrude or click twice to start another bone.");
  }
  function toggleVoxelModeBoneDraw() {
    voxelModeBoneDraw.active = !voxelModeBoneDraw.active;
    clearVoxelModeBoneDrawAnchor();
    const model = voxelModel();
    if (voxelModeBoneDraw.active) {
      voxelModeBoneEdit.active = false;
      voxelModeBindPaint.active = false;
      voxelModeWeightPaint.active = false;
      activateVoxelModeTab("rig", "bones");
      model.rigVisible = true;
      model.rigPreview = false;
      if (voxelModeRigShowInput) voxelModeRigShowInput.checked = true;
      if (voxelModeRigPreviewInput) voxelModeRigPreviewInput.checked = false;
      renderVoxelModePartControls();
      setStatus(voxelModeArmatureBones().length ? "Draw Bones is on. Click a bone endpoint, then click where the extruded end should go." : "Draw Bones is on. Click Bone 1's head, then click its tail.");
      voxelModePreviewCanvas?.focus();
    } else setStatus("Draw Bones turned off.");
    updateVoxelModeBoneControls();
    drawVoxelModePreview();
    saveLocal();
  }
  function voxelModeSelectBoneDrawEndpoint(handle) {
    const attached = handle?.boneIds?.map(voxelModeBoneById).filter(Boolean) || [];
    const tailBone = attached.find(bone => bone.tailJointId === handle.jointId);
    voxelModeBoneDraw.startPoint = { ...handle.world };
    voxelModeBoneDraw.startJointId = handle.jointId;
    voxelModeBoneDraw.currentPartId = tailBone?.partId || "";
    const selectedBone = tailBone || attached[0] || null;
    if (selectedBone) {
      voxelModel().activePartId = selectedBone.partId;
      const armature = voxelModeArmature();
      armature.activeBoneId = selectedBone.id;
      armature.activeJointId = handle.jointId;
    }
    renderVoxelModePartControls();
    updateVoxelModeBoneControls();
    drawVoxelModeSlice();
    drawVoxelModePreview();
    setStatus(tailBone ? `Selected ${tailBone.name}'s tail. Click to extrude a child bone.` : "Selected the armature root end. Click to extrude a connected parent bone.");
  }
  function voxelModeCreateRootHeadExtrusion(point, sourceBone, before) {
    const sourcePart = voxelModePartById(sourceBone?.partId);
    const start = voxelModeBoneDraw.startPoint;
    if (!sourcePart || !start) return false;
    const parent = voxelModeCreateJoint(start, "", point);
    sourcePart.parentId = parent.id;
    delete sourcePart.rigHead;
    voxelModeArmature();
    const newBone = voxelModeBoneByPartId(parent.id);
    const bound = bindVoxelModeBoneSegment(point, start, parent.id);
    voxelModeBoneDraw.currentPartId = "";
    voxelModeBoneDraw.startPoint = { ...point };
    voxelModeBoneDraw.startJointId = newBone?.headJointId || "";
    invalidateVoxelModePreviewBlocks();
    syncVoxelModelFromMap();
    pushVoxelModeSnapshotHistory(before);
    renderVoxelMode();
    updateVoxelModeBoneControls();
    saveLocal();
    setStatus(`Extruded ${newBone?.name || parent.name} from the root end${bound ? ` and bound ${bound} voxel${bound === 1 ? "" : "s"}` : ""}. Click again to continue outward.`);
    return true;
  }
  function placeVoxelModeBoneJoint(hit) {
    const point = voxelModeBonePointFromHit(hit);
    if (!point) return false;
    if (hit.type === "rig-joint") { voxelModeSelectBoneDrawEndpoint(hit.handle); return true; }
    const current = voxelModePartById(voxelModeBoneDraw.currentPartId);
    const before = cloneVoxelModeModel();
    if (current) {
      const joint = voxelModeCreateJoint(point, current.id);
      voxelModeArmature();
      const bound = bindVoxelModeBoneSegment(current.pivot, point, joint.id);
      voxelModeBoneDraw.currentPartId = joint.id;
      voxelModeBoneDraw.startPoint = { ...point };
      voxelModeBoneDraw.startJointId = voxelModeBoneByPartId(joint.id)?.tailJointId || "";
      invalidateVoxelModePreviewBlocks();
      syncVoxelModelFromMap();
      pushVoxelModeSnapshotHistory(before);
      renderVoxelMode();
      updateVoxelModeBoneControls();
      saveLocal();
      setStatus(`Extruded ${joint.name}${bound ? ` and bound ${bound} voxel${bound === 1 ? "" : "s"}` : ""}. Click again to continue the chain.`);
      return true;
    }
    if (!voxelModeBoneDraw.startPoint) {
      voxelModeBoneDraw.startPoint = { ...point };
      voxelModeBoneDraw.startJointId = "";
      updateVoxelModeBoneControls();
      drawVoxelModePreview();
      setStatus(voxelModeArmatureBones().length ? "Placed a new bone head. Click to place its tail." : "Placed Bone 1's head. Click to place its tail.");
      return true;
    }
    const sourceBone = voxelModeBoneDraw.startJointId ? voxelModeJointBones(voxelModeBoneDraw.startJointId).find(bone => bone.headJointId === voxelModeBoneDraw.startJointId && !bone.parentBoneId) : null;
    if (sourceBone) return voxelModeCreateRootHeadExtrusion(point, sourceBone, before);
    const head = { ...voxelModeBoneDraw.startPoint };
    const joint = voxelModeCreateJoint(point, "", head);
    voxelModeArmature();
    const bound = bindVoxelModeBoneSegment(head, point, joint.id);
    voxelModeBoneDraw.currentPartId = joint.id;
    voxelModeBoneDraw.startPoint = { ...point };
    voxelModeBoneDraw.startJointId = voxelModeBoneByPartId(joint.id)?.tailJointId || "";
    invalidateVoxelModePreviewBlocks();
    syncVoxelModelFromMap();
    pushVoxelModeSnapshotHistory(before);
    renderVoxelMode();
    updateVoxelModeBoneControls();
    saveLocal();
    setStatus(`Created ${joint.name}${bound ? ` and bound ${bound} voxel${bound === 1 ? "" : "s"}` : ""}. Click again to extrude from its tail.`);
    return true;
  }

  return {
    voxelModeParts, voxelModePartById, voxelModeSelectedPart, voxelModePartVisible, voxelModePartOpacity,
    voxelModePartLocked, activateVoxelModeTab, voxelModePoseModeActive, setupVoxelModeTabs,
    voxelModePartCubeCount, voxelModeUniquePartId, voxelModePartDescendants, voxelModeDistanceToSegment,
    voxelModeArmature, voxelModeArmatureParts, voxelModeArmatureJoints, voxelModeArmatureBones,
    voxelModeBoneById, voxelModeBoneByPartId, voxelModeSelectedBone, voxelModeBoneJoint, voxelModeJointPart,
    voxelModeJointBones, voxelModeSelectedJoint, voxelModeJointLabel, voxelModeSelectArmaturePoint,
    voxelModeSetJointPosition, updateVoxelModeJointEditor, readVoxelModeJointFields, reparentVoxelModeBone,
    addVoxelModeBone, extrudeVoxelModeBone, beginVoxelModeBoneExtrude, insertVoxelModeBoneJoint,
    dissolveVoxelModeBone, toggleVoxelModeBoneEdit, voxelModeJointDragPosition, voxelModeBoneDragInteraction, voxelModePoseDragFrame, voxelModePoseDragDelta, voxelModeProjectedWorldPoint,
    voxelModeArmatureReport, updateVoxelModeArmatureSummary, renderVoxelModeBoneList, autoBindVoxelModeArmature,
    validateVoxelModeArmature, voxelModeBonePointFromHit, updateVoxelModeBindControls, toggleVoxelModeBindPaint,
    setVoxelModeBindingView, updateVoxelModeWeightControls, toggleVoxelModeWeightPaint,
    applyVoxelModeWeightPaint, clearVoxelModePaintedWeights, applyVoxelModeBindingPaint,
    voxelModeReadBoneFields, updateVoxelModeBoneControls, clearVoxelModeBoneDrawAnchor,
    finishVoxelModeBoneChain, toggleVoxelModeBoneDraw, placeVoxelModeBoneJoint
  };
})();
