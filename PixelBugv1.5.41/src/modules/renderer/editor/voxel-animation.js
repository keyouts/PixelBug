const {
  voxelModeCurrentPoseSnapshot, voxelModeApplyPoseSnapshot, voxelModeAnimationFrames,
  voxelModeAnimationActiveIndex, syncVoxelModeAnimationFrameFromModel, voxelModeAnimationAdjacentIndex,
  renderVoxelModePoseLibrary, saveVoxelModePose, applyVoxelModePose, deleteVoxelModePose, copyVoxelModePose,
  pasteVoxelModePose, mirrorVoxelModePose, reverseVoxelModeAnimation, updateVoxelModeAnimationControls,
  moveVoxelModeAnimationFrame, jumpVoxelModeAnimationFrame, addVoxelModeAnimationFrame,
  captureVoxelModeAnimationFrame, deleteVoxelModeAnimationFrame, reorderVoxelModeAnimationFrame,
  updateVoxelModeAnimationDuration, applyVoxelModeAnimationDurationToAll, updateVoxelModeAnimationSettings,
  importVoxelModeAnimationFromFrames, updateVoxelModeAnimationLoop, toggleVoxelModeAnimationPreview,
  clearVoxelModeAnimation, exportVoxelModeSpinGIF, exportVoxelModeAnimationGIF, exportVoxelModeAnimationSheet,
  exportVoxelModeAnimationJSON, importVoxelModeJSON, exportVoxelModeJSON, captureVoxelPoseToBase,
  exportVoxelModePNG, exportVoxelModeTransparentPNG
} = (() => {
  // Module state
  let voxelModePoseClipboard = null;
  let voxelModeAnimationLastTime = 0;
  let voxelModeAnimationRequest = 0;
  let voxelModeAnimationDirection = 1;
  let voxelModeAnimationElapsed = 0;
  let voxelModeAnimationTimelineSignature = "";

  // Pose frames
  function voxelModeCurrentPoseSnapshot() {
    const poses = {};
    voxelModeParts().forEach(part => {
      poses[part.id] = {
        translation: { ...part.translation },
        rotation: { ...part.rotation },
        scale: { ...part.scale }
      };
    });
    return poses;
  }
  function voxelModePoseSnapshotCount(poses) {
    if (!poses || typeof poses !== "object") return 0;
    return Object.values(poses).reduce((count, pose) => {
      const moved = Math.abs(Number(pose?.translation?.x) || 0) + Math.abs(Number(pose?.translation?.y) || 0) + Math.abs(Number(pose?.translation?.z) || 0);
      const rotated = Math.abs(Number(pose?.rotation?.x) || 0) + Math.abs(Number(pose?.rotation?.y) || 0) + Math.abs(Number(pose?.rotation?.z) || 0);
      const scaled = Math.abs((Number(pose?.scale?.x) || 1) - 1) + Math.abs((Number(pose?.scale?.y) || 1) - 1) + Math.abs((Number(pose?.scale?.z) || 1) - 1);
      return count + Number(moved + rotated + scaled > 0.0001);
    }, 0);
  }
  function voxelModePoseSnapshotsMatch(left, right) {
    if (!left || !right) return left === right;
    const partIds = voxelModeParts().map(part => part.id);
    return partIds.every(partId => {
      const a = left[partId] || {};
      const b = right[partId] || {};
      return ["translation", "rotation", "scale"].every(field => ["x", "y", "z"].every(axis => Math.abs(Number(a[field]?.[axis] ?? (field === "scale" ? 1 : 0)) - Number(b[field]?.[axis] ?? (field === "scale" ? 1 : 0))) < 0.0001));
    });
  }
  function voxelModeApplyPoseSnapshot(poses) {
    if (!poses || typeof poses !== "object") return false;
    let changed = false;
    voxelModeParts().forEach(part => {
      const pose = poses[part.id] || {};
      const translation = voxelModeVector(pose.translation, {}, -96, 96);
      const rotation = voxelModeVector(pose.rotation, {}, -360, 360);
      const scale = voxelModeVector(pose.scale, { x: 1, y: 1, z: 1 }, 0.1, 8);
      if (!voxelModePoseSnapshotsMatch({ [part.id]: { translation: part.translation, rotation: part.rotation, scale: part.scale } }, { [part.id]: { translation, rotation, scale } })) changed = true;
      part.translation = translation;
      part.rotation = rotation;
      part.scale = scale;
    });
    return changed;
  }
  function voxelModeEnsureAnimationPoseSnapshots(poses = voxelModeCurrentPoseSnapshot()) {
    voxelModeAnimationFrames().forEach(frameData => {
      if (frameData.poses == null) frameData.poses = clone(poses);
    });
  }
  function voxelModeAnimationFrames() {
    const frames = voxelModel().animationFrames;
    return Array.isArray(frames) ? frames : [];
  }
  function voxelModeAnimationActiveIndex() {
    const frames = voxelModeAnimationFrames();
    if (!frames.length) return -1;
    return Math.max(0, Math.min(voxelModeAnimationEditingFrame < 0 ? 0 : voxelModeAnimationEditingFrame, frames.length - 1));
  }
  function voxelModeAnimationSignature(frames = voxelModeAnimationFrames()) {
    return frames.map((frameData, index) => {
      let hash = 0;
      const cubes = Array.isArray(frameData.cubes) ? frameData.cubes : [];
      cubes.forEach(cube => {
        const color = String(cube.color || "");
        hash = (hash * 31 + cube.x * 3 + cube.y * 5 + cube.z * 7 + color.charCodeAt(1) + color.charCodeAt(3) + color.charCodeAt(5)) >>> 0;
      });
      const poseCount = voxelModePoseSnapshotCount(frameData.poses);
      const poseHash = frameData.poses ? Object.entries(frameData.poses).reduce((value, [partId, pose]) => {
        const numbers = [pose?.translation?.x, pose?.translation?.y, pose?.translation?.z, pose?.rotation?.x, pose?.rotation?.y, pose?.rotation?.z, pose?.scale?.x, pose?.scale?.y, pose?.scale?.z];
        return numbers.reduce((sum, number) => (sum * 31 + Math.round((Number(number) || 0) * 1000)) >>> 0, (value * 31 + partId.length) >>> 0);
      }, 0) : 0;
      return `${index}:${frameData.duration}:${cubes.length}:${hash}:${poseCount}:${poseHash}`;
    }).join("|");
  }
  function voxelModeAnimationCubesMatch(left = [], right = []) {
    if (left.length !== right.length) return false;
    for (let index = 0; index < left.length; index++) {
      const a = left[index];
      const b = right[index];
      if (a.x !== b.x || a.y !== b.y || a.z !== b.z || a.color !== b.color || (a.material || "matte") !== (b.material || "matte") || (a.partId || "part-root") !== (b.partId || "part-root") || (a.boneId || "") !== (b.boneId || "") || !(VoxelWeighting?.equal(a.weights, b.weights) ?? true)) return false;
    }
    return true;
  }
  function syncVoxelModeAnimationFrameFromModel(force = false) {
    const model = voxelModel();
    const frames = voxelModeAnimationFrames();
    const activeIndex = voxelModeAnimationActiveIndex();
    if (activeIndex < 0 || !frames[activeIndex]) return false;
    if (!force && model.animationAutoCapture === false) return false;
    syncVoxelModelFromMap();
    const cubes = voxelModeSortedCubes().map(cube => ({ ...cube }));
    const poses = voxelModeCurrentPoseSnapshot();
    const cubesChanged = !voxelModeAnimationCubesMatch(frames[activeIndex].cubes || [], cubes);
    const posesChanged = !voxelModePoseSnapshotsMatch(frames[activeIndex].poses, poses);
    if (!cubesChanged && !posesChanged) return false;
    voxelModeEnsureAnimationPoseSnapshots(poses);
    frames[activeIndex].cubes = cubes;
    frames[activeIndex].poses = poses;
    voxelModeAnimationTimelineSignature = "";
    saveLocal();
    return true;
  }
  function voxelModeAnimationAdjacentIndex(offset) {
    const frames = voxelModeAnimationFrames();
    const activeIndex = voxelModeAnimationActiveIndex();
    if (activeIndex < 0 || !offset || frames.length < 2) return -1;
    const target = activeIndex + offset;
    if (target >= 0 && target < frames.length) return target;
    if (voxelModel().animationLoopMode === "loop") return (target + frames.length) % frames.length;
    return -1;
  }
  function drawVoxelModeAnimationThumbnail(canvasEl, frameData) {
    const context = canvasEl.getContext("2d", { alpha: false });
    const width = canvasEl.width;
    const height = canvasEl.height;
    context.imageSmoothingEnabled = false;
    context.fillStyle = canvasBackgroundColor();
    context.fillRect(0, 0, width, height);
    const cubes = Array.isArray(frameData?.cubes) ? frameData.cubes : [];
    if (!cubes.length) {
      context.fillStyle = canvasMutedColor();
      context.font = "900 10px system-ui, sans-serif";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText("Empty", width / 2, height / 2);
      return;
    }
    const visible = new Map();
    cubes.forEach(cube => {
      const key = `${cube.x},${cube.y}`;
      const current = visible.get(key);
      if (!current || cube.z >= current.z) visible.set(key, cube);
    });
    const items = Array.from(visible.values());
    const minX = Math.min(...items.map(cube => cube.x));
    const maxX = Math.max(...items.map(cube => cube.x));
    const minY = Math.min(...items.map(cube => cube.y));
    const maxY = Math.max(...items.map(cube => cube.y));
    const cols = Math.max(1, maxX - minX + 1);
    const rows = Math.max(1, maxY - minY + 1);
    const cell = Math.max(1, Math.floor(Math.min((width - 6) / cols, (height - 6) / rows)));
    const ox = Math.floor((width - cols * cell) / 2);
    const oy = Math.floor((height - rows * cell) / 2);
    items.sort((a, b) => a.y - b.y || a.x - b.x).forEach(cube => {
      context.fillStyle = cube.color;
      context.fillRect(ox + (cube.x - minX) * cell, oy + (cube.y - minY) * cell, cell, cell);
    });
  }
  function renderVoxelModeAnimationTimeline(force = false) {
    if (!voxelModeTimeline) return;
    const frames = voxelModeAnimationFrames();
    const activeIndex = voxelModeAnimationActiveIndex();
    const signature = `${activeIndex}|${voxelModeAnimationSignature(frames)}`;
    if (!force && signature === voxelModeAnimationTimelineSignature) return;
    voxelModeAnimationTimelineSignature = signature;
    voxelModeTimeline.replaceChildren();
    if (!frames.length) {
      const empty = document.createElement("div");
      empty.className = "voxel-animation-empty";
      empty.textContent = "Add a frame or import Base Mode frames to begin.";
      voxelModeTimeline.appendChild(empty);
      return;
    }
    frames.forEach((frameData, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "voxel-animation-frame";
      button.dataset.frameIndex = String(index);
      button.setAttribute("role", "option");
      button.setAttribute("aria-selected", String(index === activeIndex));
      const poseCount = voxelModePoseSnapshotCount(frameData.poses);
      button.setAttribute("aria-label", `Frame ${index + 1}, ${frameData.duration} milliseconds, ${frameData.cubes?.length || 0} cubes, ${poseCount ? `${poseCount} posed bone${poseCount === 1 ? "" : "s"}` : "rest pose"}`);
      const canvasEl = document.createElement("canvas");
      canvasEl.width = 68;
      canvasEl.height = 48;
      canvasEl.setAttribute("aria-hidden", "true");
      const title = document.createElement("strong");
      title.textContent = `Frame ${index + 1}`;
      const details = document.createElement("small");
      details.textContent = `${frameData.duration} ms · ${frameData.cubes?.length || 0} cubes · ${poseCount ? `${poseCount} posed` : "rest pose"}`;
      button.append(canvasEl, title, details);
      button.addEventListener("click", () => loadVoxelModeAnimationFrame(index));
      voxelModeTimeline.appendChild(button);
      drawVoxelModeAnimationThumbnail(canvasEl, frameData);
    });
  }
  function updateVoxelModeAnimationPlaybackIndicator(index = voxelModeAnimationFrame) {
    const frames = voxelModeAnimationFrames();
    if (!frames.length) return;
    const safeIndex = Math.max(0, Math.min(index, frames.length - 1));
    voxelModeTimeline?.querySelectorAll(".voxel-animation-frame").forEach((button, buttonIndex) => button.classList.toggle("is-preview", voxelModeAnimationPlaying && buttonIndex === safeIndex));
    if (voxelModeFrameOutput) voxelModeFrameOutput.textContent = voxelModeAnimationPlaying ? `Preview ${safeIndex + 1} of ${frames.length}` : `Frame ${voxelModeAnimationActiveIndex() + 1} of ${frames.length}`;
  }
  function renderVoxelModePoseLibrary() {
    if (!voxelModePoseSelect) return;
    const poses = Array.isArray(voxelModel().poseLibrary) ? voxelModel().poseLibrary : [];
    const selected = voxelModePoseSelect.value;
    voxelModePoseSelect.innerHTML = poses.length ? "" : '<option value="">No saved poses</option>';
    poses.forEach(pose => {
      const option = document.createElement("option");
      option.value = pose.id;
      option.textContent = pose.name;
      voxelModePoseSelect.appendChild(option);
    });
    if (poses.some(pose => pose.id === selected)) voxelModePoseSelect.value = selected;
    const hasPose = Boolean(poses.find(pose => pose.id === voxelModePoseSelect.value));
    if (voxelModePoseApplyBtn) voxelModePoseApplyBtn.disabled = !hasPose;
    if (voxelModePoseDeleteBtn) voxelModePoseDeleteBtn.disabled = !hasPose;
    if (voxelModePosePasteBtn) voxelModePosePasteBtn.disabled = !voxelModePoseClipboard;
  }
  function saveVoxelModePose() {
    const model = voxelModel();
    const name = voxelModeCleanPartName(voxelModePoseNameInput?.value, `Pose ${model.poseLibrary.length + 1}`).slice(0, 28);
    const id = `${voxelModeCleanPartId(`pose-${name}`) || "pose"}-${Date.now().toString(36)}`;
    model.poseLibrary = [...model.poseLibrary, { id, name, poses: clone(voxelModeCurrentPoseSnapshot()) }].slice(-32);
    renderVoxelModePoseLibrary();
    voxelModePoseSelect.value = id;
    if (voxelModePoseNameInput) voxelModePoseNameInput.value = "";
    saveLocal();
    setStatus(`Saved pose ${name}.`);
  }
  function applyVoxelModePose() {
    const model = voxelModel();
    const pose = model.poseLibrary.find(item => item.id === voxelModePoseSelect?.value);
    if (!pose) return setStatus("Choose a saved pose first.");
    const before = cloneVoxelModeModel();
    voxelModeApplyPoseSnapshot(pose.poses);
    invalidateVoxelModePreviewBlocks();
    pushVoxelModeSnapshotHistory(before);
    renderVoxelMode();
    saveLocal();
    setStatus(`Applied pose ${pose.name}.`);
  }
  function deleteVoxelModePose() {
    const model = voxelModel();
    const pose = model.poseLibrary.find(item => item.id === voxelModePoseSelect?.value);
    if (!pose) return setStatus("Choose a saved pose first.");
    model.poseLibrary = model.poseLibrary.filter(item => item.id !== pose.id);
    renderVoxelModePoseLibrary();
    saveLocal();
    setStatus(`Deleted pose ${pose.name}.`);
  }
  function copyVoxelModePose() {
    voxelModePoseClipboard = clone(voxelModeCurrentPoseSnapshot());
    renderVoxelModePoseLibrary();
    setStatus("Copied the current pose.");
  }
  function pasteVoxelModePose() {
    if (!voxelModePoseClipboard) return setStatus("Copy a pose first.");
    const before = cloneVoxelModeModel();
    voxelModeApplyPoseSnapshot(voxelModePoseClipboard);
    invalidateVoxelModePreviewBlocks();
    pushVoxelModeSnapshotHistory(before);
    renderVoxelMode();
    saveLocal();
    setStatus("Pasted the copied pose.");
  }
  function mirrorVoxelModePose() {
    const before = cloneVoxelModeModel();
    const mirrored = clone(voxelModeCurrentPoseSnapshot());
    Object.values(mirrored).forEach(pose => {
      pose.translation.x = -(Number(pose.translation.x) || 0);
      pose.rotation.y = -(Number(pose.rotation.y) || 0);
      pose.rotation.z = -(Number(pose.rotation.z) || 0);
    });
    voxelModeApplyPoseSnapshot(mirrored);
    invalidateVoxelModePreviewBlocks();
    pushVoxelModeSnapshotHistory(before);
    renderVoxelMode();
    saveLocal();
    setStatus("Mirrored the current pose across X.");
  }
  function reverseVoxelModeAnimation() {
    const frames = voxelModeAnimationFrames();
    if (frames.length < 2) return setStatus("Add at least two frames before reversing.");
    syncVoxelModeAnimationFrameFromModel();
    const before = cloneVoxelModeModel();
    frames.reverse();
    frames.forEach((frameData, index) => { frameData.index = index; });
    voxelModeAnimationEditingFrame = frames.length - 1 - voxelModeAnimationActiveIndex();
    voxelModel().animationActiveFrame = voxelModeAnimationEditingFrame;
    voxelModeAnimationFrame = voxelModeAnimationEditingFrame;
    voxelModeAnimationTimelineSignature = "";
    pushVoxelModeSnapshotHistory(before);
    loadVoxelModeAnimationFrame(voxelModeAnimationEditingFrame, { captureCurrent: false, silent: true });
    setStatus("Reversed the animation frames.");
  }
  function updateVoxelModeAnimationControls() {
    const model = voxelModel();
    const frames = voxelModeAnimationFrames();
    const count = frames.length;
    const filled = frames.filter(item => item.cubes?.length).length;
    const totalDuration = frames.reduce((sum, item) => sum + Math.max(40, Number(item.duration) || 120), 0);
    const posedFrames = frames.filter(item => voxelModePoseSnapshotCount(item.poses) > 0).length;
    const activeIndex = voxelModeAnimationActiveIndex();
    const activeFrame = activeIndex >= 0 ? frames[activeIndex] : null;
    if (voxelModeAnimationInfo) voxelModeAnimationInfo.textContent = count ? `${count} frame${count === 1 ? "" : "s"} · ${filled} with voxels · ${posedFrames} with armature poses · ${(totalDuration / 1000).toFixed(totalDuration < 10000 ? 2 : 1)} seconds total.` : "No animation frames yet.";
    if (voxelModeFrameOutput) voxelModeFrameOutput.textContent = count ? `Frame ${activeIndex + 1} of ${count}` : "Frame 0 of 0";
    if (voxelModeFrameDurationInput) { voxelModeFrameDurationInput.disabled = !activeFrame; voxelModeFrameDurationInput.value = String(activeFrame?.duration || 120); }
    if (voxelModeDurationAllBtn) voxelModeDurationAllBtn.disabled = !activeFrame;
    if (voxelModeFrameFirstBtn) voxelModeFrameFirstBtn.disabled = count < 2 || activeIndex <= 0;
    if (voxelModeFramePrevBtn) voxelModeFramePrevBtn.disabled = count < 2;
    if (voxelModeFrameNextBtn) voxelModeFrameNextBtn.disabled = count < 2;
    if (voxelModeFrameLastBtn) voxelModeFrameLastBtn.disabled = count < 2 || activeIndex >= count - 1;
    if (voxelModeFrameDuplicateBtn) voxelModeFrameDuplicateBtn.disabled = !activeFrame;
    if (voxelModeFrameCaptureBtn) voxelModeFrameCaptureBtn.disabled = !activeFrame;
    if (voxelModeFrameDeleteBtn) voxelModeFrameDeleteBtn.disabled = !activeFrame;
    if (voxelModeFrameLeftBtn) voxelModeFrameLeftBtn.disabled = !activeFrame || activeIndex <= 0;
    if (voxelModeFrameRightBtn) voxelModeFrameRightBtn.disabled = !activeFrame || activeIndex >= count - 1;
    if (voxelModeAnimationLoopSelect) voxelModeAnimationLoopSelect.value = model.animationLoopMode || "loop";
    if (voxelModeAnimationInterpolationSelect) voxelModeAnimationInterpolationSelect.value = model.animationInterpolation || "step";
    if (voxelModeAnimationSpeedSelect) voxelModeAnimationSpeedSelect.value = String(model.animationSpeed || 1);
    if (voxelModeAnimationExportScaleSelect) voxelModeAnimationExportScaleSelect.value = String(model.animationExportScale || 0.5);
    if (voxelModeAnimationOnionInput) voxelModeAnimationOnionInput.checked = model.animationOnionSkin === true;
    if (voxelModeAnimationAutoCaptureInput) voxelModeAnimationAutoCaptureInput.checked = model.animationAutoCapture !== false;
    if (voxelModeAnimationOnionOpacityInput) { voxelModeAnimationOnionOpacityInput.disabled = model.animationOnionSkin !== true; voxelModeAnimationOnionOpacityInput.value = String(Math.round((Number(model.animationOnionOpacity) || 0.35) * 100)); }
    if (voxelModeAnimationOnionOutput) voxelModeAnimationOnionOutput.textContent = `${Math.round((Number(model.animationOnionOpacity) || 0.35) * 100)}%`;
    if (voxelModePreviewAnimationBtn) {
      voxelModePreviewAnimationBtn.disabled = !count;
      voxelModePreviewAnimationBtn.classList.toggle("active", voxelModeAnimationPlaying);
      voxelModePreviewAnimationBtn.setAttribute("aria-pressed", String(voxelModeAnimationPlaying));
      voxelModePreviewAnimationBtn.setAttribute("aria-label", voxelModeAnimationPlaying ? "Stop animation" : "Play animation");
      voxelModePreviewAnimationBtn.textContent = voxelModeAnimationPlaying ? "Stop" : "Play";
    }
    if (voxelModeExportAnimationBtn) voxelModeExportAnimationBtn.disabled = !count;
    if (voxelModeExportAnimationSheetBtn) voxelModeExportAnimationSheetBtn.disabled = !count;
    if (voxelModeExportAnimationJsonBtn) voxelModeExportAnimationJsonBtn.disabled = !count;
    if (voxelModeClearAnimationBtn) voxelModeClearAnimationBtn.disabled = !count;
    if (voxelModeReverseAnimationBtn) voxelModeReverseAnimationBtn.disabled = count < 2;
    renderVoxelModePoseLibrary();
    renderVoxelModeAnimationTimeline();
    updateVoxelModeAnimationPlaybackIndicator();
  }
  function loadVoxelModeAnimationFrame(index, options = {}) {
    const model = voxelModel();
    const frames = voxelModeAnimationFrames();
    if (!frames.length) return setStatus("Add or import a frame first.");
    const targetIndex = ((Math.round(Number(index) || 0) % frames.length) + frames.length) % frames.length;
    if (options.captureCurrent !== false && targetIndex !== voxelModeAnimationActiveIndex()) syncVoxelModeAnimationFrameFromModel();
    voxelModeAnimationPlaying = false;
    voxelModeAnimationEditingFrame = targetIndex;
    model.animationActiveFrame = targetIndex;
    voxelModeAnimationFrame = targetIndex;
    voxelModeAnimationDirection = 1;
    voxelModeAnimationElapsed = 0;
    const frameData = frames[targetIndex];
    const partIds = new Set(voxelModeParts().map(part => part.id));
    const fallbackPartId = voxelModeParts()[0].id;
    const boneIds = new Set(voxelModeArmatureBones().map(bone => bone.id));
    const fallbackBoneId = voxelModeArmatureBones()[0]?.id || "";
    voxelModeCubeMap = new Map(frameData.cubes.map(cube => {
      const partId = partIds.has(cube.partId) ? cube.partId : fallbackPartId;
      const boneId = boneIds.has(cube.boneId) ? cube.boneId : voxelModeBoneByPartId(partId)?.id || fallbackBoneId;
      return [voxelModeKey(cube.x, cube.y, cube.z), { ...cube, partId, boneId }];
    }));
    if (frameData.poses) voxelModeApplyPoseSnapshot(frameData.poses);
    invalidateVoxelModePreviewBlocks();
    syncVoxelModelFromMap();
    voxelModeAnimationTimelineSignature = "";
    updateVoxelModeAnimationLoop();
    renderVoxelMode();
    saveLocal();
    requestAnimationFrame(() => voxelModeTimeline?.querySelector(`[data-frame-index="${targetIndex}"]`)?.scrollIntoView({ block: "nearest", inline: "center" }));
    if (options.silent !== true) setStatus(`Loaded frame ${targetIndex + 1}.`);
  }
  function moveVoxelModeAnimationFrame(amount) {
    const frames = voxelModeAnimationFrames();
    if (!frames.length) return setStatus("Add or import a frame first.");
    loadVoxelModeAnimationFrame(voxelModeAnimationActiveIndex() + amount);
  }
  function jumpVoxelModeAnimationFrame(index) {
    const frames = voxelModeAnimationFrames();
    if (!frames.length) return setStatus("Add or import a frame first.");
    loadVoxelModeAnimationFrame(index);
  }
  function addVoxelModeAnimationFrame(duplicate = false) {
    const model = voxelModel();
    syncVoxelModeAnimationFrameFromModel();
    syncVoxelModelFromMap();
    const before = cloneVoxelModeModel();
    const frames = voxelModeAnimationFrames();
    const activeIndex = voxelModeAnimationActiveIndex();
    const current = activeIndex >= 0 ? frames[activeIndex] : null;
    const cubes = duplicate && current ? current.cubes.map(cube => ({ ...cube })) : voxelModeSortedCubes().map(cube => ({ ...cube }));
    const poses = duplicate && current?.poses ? clone(current.poses) : voxelModeCurrentPoseSnapshot();
    const duration = duplicate && current ? current.duration : 120;
    const insertAt = current ? activeIndex + 1 : frames.length;
    frames.splice(insertAt, 0, { index: insertAt, duration, cubes, poses });
    frames.forEach((frameData, index) => { frameData.index = index; });
    model.animationFrames = frames.slice(0, MAX_PROJECT_FRAMES);
    voxelModeAnimationEditingFrame = Math.min(insertAt, model.animationFrames.length - 1);
    model.animationActiveFrame = voxelModeAnimationEditingFrame;
    voxelModeAnimationFrame = voxelModeAnimationEditingFrame;
    voxelModeAnimationTimelineSignature = "";
    pushVoxelModeSnapshotHistory(before);
    updateVoxelModeAnimationControls();
    saveLocal();
    setStatus(duplicate ? "Duplicated the current frame." : "Added a frame from the current model.");
  }
  function captureVoxelModeAnimationFrame() {
    const frames = voxelModeAnimationFrames();
    const activeIndex = voxelModeAnimationActiveIndex();
    if (!frames.length || activeIndex < 0) return setStatus("Add or load a frame before capturing.");
    syncVoxelModelFromMap();
    const before = cloneVoxelModeModel();
    voxelModeEnsureAnimationPoseSnapshots(voxelModeCurrentPoseSnapshot());
    frames[activeIndex].cubes = voxelModeSortedCubes().map(cube => ({ ...cube }));
    frames[activeIndex].poses = voxelModeCurrentPoseSnapshot();
    voxelModeAnimationTimelineSignature = "";
    pushVoxelModeSnapshotHistory(before);
    updateVoxelModeAnimationControls();
    saveLocal();
    setStatus(`Saved the current model and armature pose to frame ${activeIndex + 1}.`);
  }
  function deleteVoxelModeAnimationFrame() {
    const model = voxelModel();
    const frames = voxelModeAnimationFrames();
    const activeIndex = voxelModeAnimationActiveIndex();
    if (!frames.length || activeIndex < 0) return setStatus("No frame is selected.");
    const before = cloneVoxelModeModel();
    frames.splice(activeIndex, 1);
    frames.forEach((frameData, index) => { frameData.index = index; });
    voxelModeAnimationEditingFrame = frames.length ? Math.min(activeIndex, frames.length - 1) : -1;
    model.animationActiveFrame = voxelModeAnimationEditingFrame;
    voxelModeAnimationFrame = Math.max(0, voxelModeAnimationEditingFrame);
    voxelModeAnimationTimelineSignature = "";
    pushVoxelModeSnapshotHistory(before);
    if (frames.length) loadVoxelModeAnimationFrame(voxelModeAnimationEditingFrame, { captureCurrent: false, silent: true });
    else { updateVoxelModeAnimationControls(); renderVoxelMode(); saveLocal(); }
    setStatus("Deleted the frame.");
  }
  function reorderVoxelModeAnimationFrame(amount) {
    const model = voxelModel();
    const frames = voxelModeAnimationFrames();
    const activeIndex = voxelModeAnimationActiveIndex();
    const targetIndex = activeIndex + amount;
    if (activeIndex < 0 || targetIndex < 0 || targetIndex >= frames.length) return;
    syncVoxelModeAnimationFrameFromModel();
    const before = cloneVoxelModeModel();
    const [frameData] = frames.splice(activeIndex, 1);
    frames.splice(targetIndex, 0, frameData);
    frames.forEach((item, index) => { item.index = index; });
    voxelModeAnimationEditingFrame = targetIndex;
    model.animationActiveFrame = targetIndex;
    voxelModeAnimationFrame = targetIndex;
    voxelModeAnimationTimelineSignature = "";
    pushVoxelModeSnapshotHistory(before);
    updateVoxelModeAnimationControls();
    saveLocal();
    requestAnimationFrame(() => voxelModeTimeline?.querySelector(`[data-frame-index="${targetIndex}"]`)?.scrollIntoView({ block: "nearest", inline: "center" }));
    setStatus(`Moved frame ${targetIndex + 1}.`);
  }
  function updateVoxelModeAnimationDuration() {
    const frames = voxelModeAnimationFrames();
    const activeIndex = voxelModeAnimationActiveIndex();
    if (activeIndex < 0 || !frames[activeIndex]) return;
    frames[activeIndex].duration = Math.max(40, Math.min(Math.round(Number(voxelModeFrameDurationInput?.value) || 120), 2000));
    voxelModeAnimationTimelineSignature = "";
    updateVoxelModeAnimationControls();
    saveLocal();
    setStatus(`Voxel frame duration set to ${frames[activeIndex].duration} milliseconds.`);
  }
  function applyVoxelModeAnimationDurationToAll() {
    const frames = voxelModeAnimationFrames();
    if (!frames.length) return;
    const duration = Math.max(40, Math.min(Math.round(Number(voxelModeFrameDurationInput?.value) || 120), 2000));
    const before = cloneVoxelModeModel();
    frames.forEach(frameData => { frameData.duration = duration; });
    voxelModeAnimationTimelineSignature = "";
    pushVoxelModeSnapshotHistory(before);
    updateVoxelModeAnimationControls();
    saveLocal();
    setStatus(`Set every frame to ${duration} milliseconds.`);
  }
  function updateVoxelModeAnimationSettings() {
    const model = voxelModel();
    if (voxelModeAnimationLoopSelect) model.animationLoopMode = ["loop", "pingpong", "once"].includes(voxelModeAnimationLoopSelect.value) ? voxelModeAnimationLoopSelect.value : "loop";
    if (voxelModeAnimationInterpolationSelect) model.animationInterpolation = voxelModeAnimationInterpolationSelect.value === "linear" ? "linear" : "step";
    if (voxelModeAnimationSpeedSelect) model.animationSpeed = [0.25, 0.5, 1, 1.5, 2, 4].includes(Number(voxelModeAnimationSpeedSelect.value)) ? Number(voxelModeAnimationSpeedSelect.value) : 1;
    if (voxelModeAnimationExportScaleSelect) model.animationExportScale = [0.5, 0.75, 1].includes(Number(voxelModeAnimationExportScaleSelect.value)) ? Number(voxelModeAnimationExportScaleSelect.value) : 0.5;
    if (voxelModeAnimationOnionInput) model.animationOnionSkin = voxelModeAnimationOnionInput.checked;
    if (voxelModeAnimationAutoCaptureInput) model.animationAutoCapture = voxelModeAnimationAutoCaptureInput.checked;
    if (voxelModeAnimationOnionOpacityInput) model.animationOnionOpacity = Math.max(0.1, Math.min((Number(voxelModeAnimationOnionOpacityInput.value) || 35) / 100, 0.8));
    updateVoxelModeAnimationControls();
    if (voxelModeAnimationPlaying) updateVoxelModeAnimationLoop();
    renderVoxelMode();
    saveLocal();
  }
  function importVoxelModeAnimationFromFrames() {
    const model = voxelModel();
    if (!state.frames.length) return setStatus("No Base Mode frames are available to import.");
    syncVoxelModelFromMap();
    const before = cloneVoxelModeModel();
    const importedPose = voxelModeCurrentPoseSnapshot();
    const frames = state.frames.map((item, index) => ({ index, duration: Math.max(40, Math.min(Math.round(Number(item.duration) || 120), 2000)), cubes: voxelModeFrameCubesFromPreview(item), poses: clone(importedPose) }));
    model.animationFrames = frames;
    const first = frames.find(item => item.cubes.length) || frames[0];
    if (first) {
      voxelModeCubeMap = new Map(first.cubes.map(cube => [voxelModeKey(cube.x, cube.y, cube.z), { ...cube }]));
      invalidateVoxelModePreviewBlocks();
      syncVoxelModelFromMap();
    }
    pushVoxelModeSnapshotHistory(before);
    voxelModeAnimationFrame = 0;
    voxelModeAnimationEditingFrame = frames.length ? 0 : -1;
    model.animationActiveFrame = voxelModeAnimationEditingFrame;
    voxelModeAnimationPlaying = false;
    voxelModeAnimationDirection = 1;
    voxelModeAnimationElapsed = 0;
    voxelModeAnimationTimelineSignature = "";
    updateVoxelModeAnimationLoop();
    renderVoxelMode();
    saveLocal();
    setStatus(`Imported ${frames.length} Base Mode frame${frames.length === 1 ? "" : "s"} into Voxel Mode animation.`);
  }
  function withVoxelModePreviewCubes(cubes, callback) {
    const model = voxelModel();
    const oldMap = voxelModeCubeMap;
    const oldCubes = model.cubes;
    const oldCache = voxelModeSurfaceFacesCache;
    const oldChunkIndex = voxelModeChunkIndex;
    const oldChunkFaces = voxelModeChunkFacesCache;
    const oldDirtyChunks = voxelModeDirtyChunks;
    voxelModeCubeMap = new Map((Array.isArray(cubes) ? cubes : []).map(cube => [voxelModeKey(cube.x, cube.y, cube.z), { ...cube, material: cube.material || "matte" }]));
    model.cubes = Array.from(voxelModeCubeMap.values());
    voxelModeSurfaceFacesCache = null;
    voxelModeChunkIndex = null;
    voxelModeChunkFacesCache = new Map();
    voxelModeDirtyChunks = new Set();
    try { return callback(); }
    finally {
      voxelModeCubeMap = oldMap;
      model.cubes = oldCubes;
      voxelModeSurfaceFacesCache = oldCache;
      voxelModeChunkIndex = oldChunkIndex;
      voxelModeChunkFacesCache = oldChunkFaces;
      voxelModeDirtyChunks = oldDirtyChunks;
    }
  }
  function withVoxelModePreviewFrame(frameData, callback, poseOverride = null) {
    const pose = voxelModeCurrentPoseSnapshot();
    const previewPose = poseOverride || frameData?.poses;
    if (previewPose) voxelModeApplyPoseSnapshot(previewPose);
    try { return withVoxelModePreviewCubes(frameData?.cubes, callback); }
    finally { voxelModeApplyPoseSnapshot(pose); }
  }
  function voxelModeAnimationPreviewNextIndex(index) {
    const model = voxelModel();
    const frames = voxelModeAnimationFrames();
    if (frames.length < 2) return index;
    if (model.animationLoopMode === "pingpong") {
      const proposed = index + voxelModeAnimationDirection;
      return proposed < 0 || proposed >= frames.length ? index - voxelModeAnimationDirection : proposed;
    }
    if (model.animationLoopMode === "once") return Math.min(index + 1, frames.length - 1);
    return (index + 1) % frames.length;
  }
  function runVoxelModeAnimationPreview(timestamp = 0) {
    const model = voxelModel();
    const frames = voxelModeAnimationFrames();
    if (!voxelModeScreen || !voxelModeAnimationPlaying || !frames.length) {
      voxelModeAnimationRequest = 0;
      voxelModeAnimationLastTime = 0;
      voxelModeAnimationElapsed = 0;
      return;
    }
    voxelModeAnimationFrame = Math.max(0, Math.min(voxelModeAnimationFrame, frames.length - 1));
    if (!voxelModeAnimationLastTime) voxelModeAnimationLastTime = timestamp;
    else {
      const delta = Math.max(0, Math.min(timestamp - voxelModeAnimationLastTime, 250));
      voxelModeAnimationLastTime = timestamp;
      voxelModeAnimationElapsed += delta * (Number(model.animationSpeed) || 1);
      let duration = Math.max(40, Number(frames[voxelModeAnimationFrame]?.duration) || 120);
      while (voxelModeAnimationElapsed >= duration && voxelModeAnimationPlaying) {
        voxelModeAnimationElapsed -= duration;
        if (model.animationLoopMode === "pingpong" && frames.length > 1) {
          let next = voxelModeAnimationFrame + voxelModeAnimationDirection;
          if (next >= frames.length || next < 0) { voxelModeAnimationDirection *= -1; next = voxelModeAnimationFrame + voxelModeAnimationDirection; }
          voxelModeAnimationFrame = Math.max(0, Math.min(next, frames.length - 1));
        } else if (model.animationLoopMode === "once") {
          if (voxelModeAnimationFrame >= frames.length - 1) {
            voxelModeAnimationPlaying = false;
            voxelModeAnimationElapsed = 0;
            updateVoxelModeAnimationControls();
            setStatus("Animation preview finished.");
            break;
          }
          voxelModeAnimationFrame += 1;
        } else voxelModeAnimationFrame = (voxelModeAnimationFrame + 1) % frames.length;
        duration = Math.max(40, Number(frames[voxelModeAnimationFrame]?.duration) || 120);
      }
    }
    const frameData = frames[voxelModeAnimationFrame] || frames[0];
    const duration = Math.max(40, Number(frameData.duration) || 120);
    let pose = frameData.poses;
    if (model.animationInterpolation === "linear" && VoxelFeatures?.poseLerp && frames.length > 1) {
      const nextFrame = frames[voxelModeAnimationPreviewNextIndex(voxelModeAnimationFrame)] || frameData;
      pose = VoxelFeatures.poseLerp(frameData.poses, nextFrame.poses, Math.max(0, Math.min(voxelModeAnimationElapsed / duration, 1)));
    }
    withVoxelModePreviewFrame(frameData, () => drawVoxelModePreview({ animationPreview: true }), pose);
    updateVoxelModeAnimationPlaybackIndicator(voxelModeAnimationFrame);
    if (voxelModeAnimationPlaying) voxelModeAnimationRequest = requestAnimationFrame(runVoxelModeAnimationPreview);
    else voxelModeAnimationRequest = 0;
  }
  function updateVoxelModeAnimationLoop() {
    cancelAnimationFrame(voxelModeAnimationRequest);
    voxelModeAnimationRequest = 0;
    voxelModeAnimationLastTime = 0;
    voxelModeAnimationElapsed = 0;
    updateVoxelModeAnimationControls();
    if (voxelModeScreen && voxelModeAnimationPlaying) voxelModeAnimationRequest = requestAnimationFrame(runVoxelModeAnimationPreview);
  }
  function toggleVoxelModeAnimationPreview() {
    const model = voxelModel();
    const frames = voxelModeAnimationFrames();
    if (!frames.length) return setStatus("Add or import a frame before previewing.");
    if (voxelModeAnimationPlaying) {
      voxelModeAnimationPlaying = false;
      updateVoxelModeAnimationLoop();
      renderVoxelMode();
      setStatus("Animation preview stopped.");
      return;
    }
    syncVoxelModeAnimationFrameFromModel();
    model.turntable = false;
    voxelModeAnimationPlaying = true;
    voxelModeAnimationFrame = Math.max(0, voxelModeAnimationActiveIndex());
    voxelModeAnimationDirection = 1;
    voxelModeAnimationElapsed = 0;
    updateVoxelModeTurntableLoop();
    updateVoxelModeAnimationLoop();
    setStatus("Animation preview started.");
  }
  function clearVoxelModeAnimation() {
    const model = voxelModel();
    if (!voxelModeAnimationFrames().length) return setStatus("There are no animation frames to clear.");
    syncVoxelModelFromMap();
    const before = cloneVoxelModeModel();
    model.animationFrames = [];
    model.animationActiveFrame = -1;
    voxelModeAnimationEditingFrame = -1;
    voxelModeAnimationFrame = 0;
    voxelModeAnimationPlaying = false;
    voxelModeAnimationTimelineSignature = "";
    pushVoxelModeSnapshotHistory(before);
    updateVoxelModeAnimationLoop();
    renderVoxelMode();
    saveLocal();
    setStatus("Animation frames cleared.");
  }
  async function exportVoxelModeSpinGIF() {
    if (!voxelModeMap().size) return setStatus("Paint some voxels before exporting a spin GIF.");
    const model = voxelModel();
    const oldTurntable = model.turntable;
    const oldAngle = voxelModeTurntableAngle;
    const oldPlaying = voxelModeAnimationPlaying;
    voxelModeAnimationPlaying = false;
    model.turntable = true;
    updateVoxelModeTurntableLoop();
    const frames = [];
    const scale = 0.5;
    for (let i = 0; i < 20; i++) {
      voxelModeTurntableAngle = i * Math.PI * 2 / 20;
      drawVoxelModePreview();
      frames.push({ pixels: canvasFramePixels(composeVoxelModePreviewCanvas(), scale), delay: 6 });
    }
    model.turntable = oldTurntable;
    voxelModeTurntableAngle = oldAngle;
    voxelModeAnimationPlaying = oldPlaying;
    updateVoxelModeTurntableLoop();
    updateVoxelModeAnimationLoop();
    drawVoxelModePreview();
    const w = frames[0]?.pixels[0]?.length || Math.round(voxelModePreviewCanvas.width * scale);
    const h = frames[0]?.pixels.length || Math.round(voxelModePreviewCanvas.height * scale);
    const gifBytes = encodeGif(frames, w, h, { transparent: false, palette: "rgb332" });
    await saveBase64("Export Voxel Mode Spin", "pixel-bug-voxel-mode-spin.gif", "GIF Image", "gif", bytesToBase64(gifBytes));
  }
  async function exportVoxelModeAnimationGIF() {
    const model = voxelModel();
    syncVoxelModeAnimationFrameFromModel();
    const framesData = voxelModeAnimationFrames();
    if (!framesData.length) return setStatus("Create or import frames before exporting.");
    const frames = [];
    const scale = [0.5, 0.75, 1].includes(Number(model.animationExportScale)) ? Number(model.animationExportScale) : 0.5;
    const oldPlaying = voxelModeAnimationPlaying;
    voxelModeAnimationPlaying = false;
    updateVoxelModeAnimationLoop();
    framesData.forEach(frameData => {
      withVoxelModePreviewFrame(frameData, () => drawVoxelModePreview({ exporting: true, hideGuides: true, hideStatus: true }));
      frames.push({ pixels: canvasFramePixels(composeVoxelModePreviewCanvas(), scale), delay: Math.max(2, Math.round((Number(frameData.duration) || 120) / 10)) });
    });
    voxelModeAnimationPlaying = oldPlaying;
    updateVoxelModeAnimationLoop();
    drawVoxelModePreview();
    const width = frames[0]?.pixels[0]?.length || Math.round(voxelModePreviewCanvas.width * scale);
    const height = frames[0]?.pixels.length || Math.round(voxelModePreviewCanvas.height * scale);
    const gifBytes = encodeGif(frames, width, height, { transparent: false, palette: "rgb332" });
    await saveBase64("Export Voxel Mode Animation", "pixel-bug-voxel-mode-animation.gif", "GIF Image", "gif", bytesToBase64(gifBytes));
  }
  async function exportVoxelModeAnimationSheet() {
    const model = voxelModel();
    syncVoxelModeAnimationFrameFromModel();
    const frames = voxelModeAnimationFrames();
    if (!frames.length) return setStatus("Create or import frames before exporting.");
    const scale = [0.5, 0.75, 1].includes(Number(model.animationExportScale)) ? Number(model.animationExportScale) : 0.5;
    const cellWidth = Math.max(1, Math.round(voxelModePreviewCanvas.width * scale));
    const cellHeight = Math.max(1, Math.round(voxelModePreviewCanvas.height * scale));
    const columns = Math.max(1, Math.ceil(Math.sqrt(frames.length)));
    const rows = Math.ceil(frames.length / columns);
    const sheet = document.createElement("canvas");
    sheet.width = cellWidth * columns;
    sheet.height = cellHeight * rows;
    const context = sheet.getContext("2d");
    context.imageSmoothingEnabled = false;
    const oldPlaying = voxelModeAnimationPlaying;
    voxelModeAnimationPlaying = false;
    updateVoxelModeAnimationLoop();
    frames.forEach((frameData, index) => {
      withVoxelModePreviewFrame(frameData, () => drawVoxelModePreview({ exporting: true, hideGuides: true, hideStatus: true }));
      const source = composeVoxelModePreviewCanvas();
      context.drawImage(source, index % columns * cellWidth, Math.floor(index / columns) * cellHeight, cellWidth, cellHeight);
    });
    voxelModeAnimationPlaying = oldPlaying;
    updateVoxelModeAnimationLoop();
    drawVoxelModePreview();
    await saveBase64("Export Voxel Animation Sheet", "pixel-bug-voxel-animation-sheet.png", "PNG Image", "png", dataUrlBase64(sheet.toDataURL("image/png")));
  }
  async function exportVoxelModeAnimationJSON() {
    const model = voxelModel();
    syncVoxelModeAnimationFrameFromModel();
    const frames = voxelModeAnimationFrames();
    if (!frames.length) return setStatus("Create or import frames before exporting.");
    const payload = {
      format: "pixelbug-voxel-animation",
      version: 2,
      width: model.width,
      height: model.height,
      depth: model.depth,
      origin: normalizeVoxelOrigin(model.origin, model.width, model.height, model.depth),
      loopMode: model.animationLoopMode || "loop",
      armature: voxelModeArmature(),
      frames: frames.map((frameData, index) => ({ index, duration: frameData.duration, cubes: frameData.cubes, poses: frameData.poses }))
    };
    const base64 = btoa(unescape(encodeURIComponent(JSON.stringify(payload, null, 2))));
    await saveBase64("Export Voxel Animation JSON", "pixel-bug-voxel-animation.json", "JSON File", "json", base64);
  }
  function buildVoxelModeJSON() {
    syncVoxelModelFromMap();
    const model = voxelModel();
    return JSON.stringify({
      format: "pixelbug-voxel-model",
      type: "pixelbug-voxel-model",
      version: 5,
      appVersion: "1.5.41",
      sourceId: model.sourceId,
      width: model.width,
      height: model.height,
      depth: model.depth,
      origin: normalizeVoxelOrigin(model.origin, model.width, model.height, model.depth),
      activePlane: model.activePlane,
      activeSlice: model.activeSlice,
      activeViewCanvas: model.activeViewCanvas,
      viewCanvases: model.viewCanvases,
      viewYaw: model.viewYaw,
      cameraPreset: model.cameraPreset,
      cameraYaw: model.cameraYaw,
      cameraPitch: model.cameraPitch,
      cameraZoom: model.cameraZoom,
      cameraPanX: model.cameraPanX,
      cameraPanY: model.cameraPanY,
      turntable: model.turntable === true,
      activeMaterial: model.activeMaterial,
      parts: voxelModeParts(),
      activePartId: model.activePartId,
      armature: voxelModeArmature(),
      bindingView: model.bindingView === true,
      rigVisible: model.rigVisible !== false,
      rigPreview: model.rigPreview !== false,
      deformationMode: model.deformationMode === "rigid" ? "rigid" : "smooth",
      renderer: model.renderer,
      projection: model.projection,
      lightingPreset: model.lightingPreset,
      lightYaw: model.lightYaw,
      lightPitch: model.lightPitch,
      ambient: model.ambient,
      ambientOcclusion: model.ambientOcclusion === true,
      floorShadow: model.floorShadow === true,
      groundPlane: model.groundPlane === true,
      depthFog: model.depthFog === true,
      outlineMode: model.outlineMode,
      fourView: model.fourView === true,
      openImportBounds: model.openImportBounds === true,
      brushSize: model.brushSize,
      brushDepth: voxelModeBrushDepth(model),
      mirrorX: model.mirrorX === true,
      mirrorY: model.mirrorY === true,
      mirrorZ: model.mirrorZ === true,
      ghostSlices: model.ghostSlices === true,
      stamps: Array.isArray(model.stamps) ? model.stamps : [],
      animationFrames: Array.isArray(model.animationFrames) ? model.animationFrames : [],
      animationActiveFrame: model.animationActiveFrame,
      animationLoopMode: model.animationLoopMode,
      animationSpeed: model.animationSpeed,
      animationExportScale: model.animationExportScale,
      animationOnionSkin: model.animationOnionSkin === true,
      animationOnionOpacity: model.animationOnionOpacity,
      animationAutoCapture: model.animationAutoCapture !== false,
      palette: state.palette || [],
      cubes: model.cubes
    }, null, 2);
  }
  async function importVoxelModeJSON() {
    try {
      const res = await window.pixelBug.openVoxelModel();
      if (!res.ok) return setStatus("Open voxel model cancelled.");
      const parsed = JSON.parse(res.text);
      window.PixelBugProjectGuard.inspect(parsed, { maxDepth: 48, maxValues: 2000000, maxStringChars: 4 * 1024 * 1024 });
      const source = parsed?.format === "pixelbug-voxel-model" || parsed?.type === "pixelbug-voxel-model" ? parsed : parsed?.voxelModel || parsed;
      if (!source || typeof source !== "object" || !Array.isArray(source.cubes)) return setStatus("The selected JSON file is not a valid Pixel Bug voxel model.");
      const before = cloneVoxelModeModel();
      state.voxelModel = normalizeVoxelModel(source);
      voxelModeCubeMap = null;
      voxelModeSelectionBox = null;
      voxelModeSelectionKeys = null;
      voxelModeSelectionDrag = null;
      voxelModeShapeDrag = null;
      invalidateVoxelModePreviewBlocks();
      const after = cloneVoxelModeModel();
      pushVoxelModeSnapshotHistory(before, after);
      renderVoxelMode();
      const viewWasFitted = ensureVoxelModeCameraVisible();
      if (viewWasFitted) renderVoxelMode();
      saveLocal();
      setStatus(`Opened voxel model with ${voxelModeMap().size} cube${voxelModeMap().size === 1 ? "" : "s"}.${viewWasFitted ? " The view was fitted so the model stays visible." : ""}`);
    } catch (error) {
      setStatus(`Could not open voxel JSON: ${error?.message || "invalid file"}.`);
    }
  }
  async function exportVoxelModeJSON() {
    const res = await window.pixelBug.saveFile({ title: "Export Voxel Model JSON", defaultPath: "pixel-bug-voxel-model.json", filters: [{ name: "Voxel Model JSON", extensions: ["json"] }], data: buildVoxelModeJSON() });
    setStatus(res.ok ? "Voxel model JSON exported." : "Save cancelled.");
  }
  function composeVoxelModePreviewCanvas(options = {}) {
    const canvas = document.createElement("canvas");
    canvas.width = voxelModePreviewCanvas.width;
    canvas.height = voxelModePreviewCanvas.height;
    const context = canvas.getContext("2d", { alpha: true });
    context.imageSmoothingEnabled = false;
    if (options.transparent !== true) {
      context.fillStyle = canvasBackgroundColor();
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    if (voxelModel().renderer === "webgl" && voxelModeGlState && voxelModeWebGLCanvas) context.drawImage(voxelModeWebGLCanvas, 0, 0, canvas.width, canvas.height);
    context.drawImage(voxelModePreviewCanvas, 0, 0, canvas.width, canvas.height);
    return canvas;
  }
  function captureVoxelModePreview(options = {}) {
    const model = voxelModel();
    const oldGround = model.groundPlane;
    const oldShadow = model.floorShadow;
    if (options.transparent === true && options.clean === true) {
      model.groundPlane = false;
      model.floorShadow = false;
    }
    try {
      drawVoxelModePreview({ transparent: options.transparent === true, hideGuides: options.clean === true, hideStatus: options.clean === true, exporting: true });
      return composeVoxelModePreviewCanvas({ transparent: options.transparent === true });
    } finally {
      model.groundPlane = oldGround;
      model.floorShadow = oldShadow;
      drawVoxelModePreview();
    }
  }
  function captureVoxelPoseToBase() {
    const result = window.PixelBugVoxelBaseCapture.capture({
      state, cubeCount: voxelModeMap().size, limit: MAX_PROJECT_FRAMES,
      name: voxelBaseCaptureName?.value || voxelModePoseNameInput?.value || "Voxel Pose", action: voxelBaseCaptureAction?.value || "none",
      finish: voxelBaseCaptureFinish?.value || "flat",
      duration: Number(frameDurationInput?.value) || 120, width: projectWidth(), height: projectHeight(), makeLayer: newLayer,
      playing: voxelModeAnimationPlaying, stop: () => { voxelModeAnimationPlaying = false; updateVoxelModeAnimationLoop(); },
      resume: () => { voxelModeAnimationPlaying = true; updateVoxelModeAnimationLoop(); },
      preview: style => style === "flat" ? window.PixelBugVoxelFlatSprite.capture({ descriptors: voxelModeSurfaceFaceDescriptors(), faceFor: (cube, faceName, cache) => voxelModeCubeFace(cube, faceName, voxelModel(), voxelModeCameraAngles().yaw, cache),
        visible: normal => voxelModeNormalDepth(normal, voxelModeCameraAngles().yaw, voxelModeCameraAngles().pitch) > 1e-5, width: projectWidth(), height: projectHeight(), makeCanvas: () => document.createElement("canvas"), opacityForPart: voxelModePartOpacity }) : captureVoxelModePreview({ transparent: true, clean: true }), beforeEdit: pushHistory
    });
    if (!result.ok) return setStatus(result.message);
    selectedAnimationFrames = new Set([result.index]);
    frameSelectionAnchor = result.index;
    if (voxelBaseCaptureName) voxelBaseCaptureName.value = "";
    syncControls(); renderAll(); setStatus(result.message);
  }
  async function exportVoxelModePNG() {
    const canvas = captureVoxelModePreview();
    await saveBase64("Export Voxel Mode Preview", "pixel-bug-voxel-mode.png", "PNG Image", "png", dataUrlBase64(canvas.toDataURL("image/png")));
  }
  async function exportVoxelModeTransparentPNG() {
    const canvas = captureVoxelModePreview({ transparent: true, clean: true });
    await saveBase64("Export Transparent Voxel Preview", "pixel-bug-voxel-mode-transparent.png", "PNG Image", "png", dataUrlBase64(canvas.toDataURL("image/png")));
  }

  return {
    voxelModeCurrentPoseSnapshot, voxelModeApplyPoseSnapshot, voxelModeAnimationFrames,
    voxelModeAnimationActiveIndex, syncVoxelModeAnimationFrameFromModel, voxelModeAnimationAdjacentIndex,
    renderVoxelModePoseLibrary, saveVoxelModePose, applyVoxelModePose, deleteVoxelModePose, copyVoxelModePose,
    pasteVoxelModePose, mirrorVoxelModePose, reverseVoxelModeAnimation, updateVoxelModeAnimationControls,
    moveVoxelModeAnimationFrame, jumpVoxelModeAnimationFrame, addVoxelModeAnimationFrame,
    captureVoxelModeAnimationFrame, deleteVoxelModeAnimationFrame, reorderVoxelModeAnimationFrame,
    updateVoxelModeAnimationDuration, applyVoxelModeAnimationDurationToAll, updateVoxelModeAnimationSettings,
    importVoxelModeAnimationFromFrames, updateVoxelModeAnimationLoop, toggleVoxelModeAnimationPreview,
    clearVoxelModeAnimation, exportVoxelModeSpinGIF, exportVoxelModeAnimationGIF, exportVoxelModeAnimationSheet,
    exportVoxelModeAnimationJSON, importVoxelModeJSON, exportVoxelModeJSON, captureVoxelPoseToBase,
    exportVoxelModePNG, exportVoxelModeTransparentPNG
  };
})();
