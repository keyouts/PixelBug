const bindVoxelEvents = () => {
  openVoxelBtn.setAttribute("aria-haspopup", "dialog");
  openVoxelBtn.setAttribute("aria-expanded", "false");
  openVoxelBtn.onclick = openVoxelModal;
  closeVoxelBtn.onclick = closeVoxelModal;




  exportVoxelBtn.onclick = () => runExportAction(exportVoxelPNG, "Voxel PNG Export");
  exportVoxelTurntableBtn.onclick = () => runExportAction(exportVoxelTurntableGIF, "Voxel Turntable Export");
  exportVoxelObjBtn.onclick = () => runExportAction(exportVoxelOBJ, "Voxel OBJ Export");
  exportVoxelNodesBtn.onclick = () => runExportAction(exportVoxelNodesJSON, "Voxel Nodes Export");
  exportVoxelGpBtn.onclick = () => runExportAction(exportVoxelGreaseJSON, "Grease Pencil Export");
  exportBlenderPackBtn.onclick = () => runExportAction(exportBlenderPack, "Blender Pack Export");
  voxelOverlay.addEventListener("click", e => { if (e.target === voxelOverlay) closeVoxelModal(); });
  openModelConverterBtn?.setAttribute("aria-haspopup", "dialog");
  openModelConverterBtn?.setAttribute("aria-expanded", "false");
  if (openModelConverterBtn) openModelConverterBtn.onclick = openModelConverterModal;
  if (closeModelConverterBtn) closeModelConverterBtn.onclick = closeModelConverterModal;
  if (modelConverterOverlay) modelConverterOverlay.addEventListener("click", e => { if (e.target === modelConverterOverlay) closeModelConverterModal(); });
  if (modelConverterInput) modelConverterInput.onchange = e => loadModelConverterFile(e.target.files);
  [modelConverterSizeInput, modelConverterShadingInput, modelConverterInkInput, ...modelConverterColorModeInputs, modelConverterTurntableXInput, modelConverterTurntableYInput, modelConverterTurntableZInput].filter(Boolean).forEach(input => { input.oninput = scheduleModelConverterPreview; input.onchange = scheduleModelConverterPreview; });
  if (modelConverterImportBtn) modelConverterImportBtn.onclick = importModelConverterLayers;
  if (modelConverterImportTurntableBtn) modelConverterImportTurntableBtn.onclick = importModelConverterTurntableLayer;
  if (voxelModeBtn) voxelModeBtn.onclick = () => setVoxelModeScreen(!voxelModeScreen);
  voxelModeViewButtons.forEach(button => button.onclick = () => {
    const cameraPreset = Number(button.dataset.voxelCamera) || 0;
    setVoxelModeCamera(cameraPreset, `${voxelModeViewName(cameraPreset)} camera selected.`);
  });
  if (voxelModeViewLeftBtn) voxelModeViewLeftBtn.onclick = () => orbitVoxelModeCamera(-Math.PI / 12, 0);
  if (voxelModeViewRightBtn) voxelModeViewRightBtn.onclick = () => orbitVoxelModeCamera(Math.PI / 12, 0);
  if (voxelModeResetCameraBtn) voxelModeResetCameraBtn.onclick = resetVoxelModeCamera;
  if (voxelModeFocusSelectionBtn) voxelModeFocusSelectionBtn.onclick = focusVoxelModeSelection;
  if (voxelModeCameraViewSaveBtn) voxelModeCameraViewSaveBtn.onclick = saveVoxelModeCameraView;
  if (voxelModeCameraViewLoadBtn) voxelModeCameraViewLoadBtn.onclick = loadVoxelModeCameraView;
  if (voxelModeCameraViewDeleteBtn) voxelModeCameraViewDeleteBtn.onclick = deleteVoxelModeCameraView;
  if (voxelModeCameraViewSelect) voxelModeCameraViewSelect.onchange = renderVoxelModeCameraViews;
  if (voxelModeZoomInput) {
    voxelModeZoomInput.oninput = event => setVoxelModeCameraZoom((Number(event.target.value) || 100) / 100, false);
    voxelModeZoomInput.onchange = event => {
      setVoxelModeCameraZoom((Number(event.target.value) || 100) / 100);
      setStatus(`Voxel preview zoom set to ${Math.round((Number(voxelModel().cameraZoom) || 1) * 100)}%.`);
    };
  }
  if (voxelModeZoomOutBtn) voxelModeZoomOutBtn.onclick = () => adjustVoxelModeCameraZoom(-0.1);
  if (voxelModeZoomInBtn) voxelModeZoomInBtn.onclick = () => adjustVoxelModeCameraZoom(0.1);
  if (voxelModeZoomFitBtn) voxelModeZoomFitBtn.onclick = fitVoxelModeCamera;
  if (voxelModeTurntableBtn) voxelModeTurntableBtn.onclick = toggleVoxelModeTurntable;
  voxelModeToolButtons.forEach(button => button.onclick = () => {
    const nextTool = button.dataset.voxelTool;
    if (!VOXEL_MODE_TOOLS.includes(nextTool)) return;
    if (voxelModeBoneDraw.active) finishVoxelModeBoneChain(true);
    if (voxelModeBindPaint.active) {
      voxelModeBindPaint.active = false;
      updateVoxelModeBindControls();
    }
    if (voxelModeWeightPaint.active) { voxelModeWeightPaint.active = false; updateVoxelModeWeightControls(); }
    if (voxelModeBoneEdit.active) {
      voxelModeBoneEdit.active = false;
      updateVoxelModeBoneControls();
    }
    voxelModel().tool = nextTool;
    if (nextTool === "bone-select") { voxelModel().rigVisible = true; activateVoxelModeTab("rig", "bones"); }
    updateVoxelModeToolButtons();
    drawVoxelModePreview();
    saveLocal();
    setStatus(nextTool === "bone-select" ? "Bone Select is on. Click a bone segment or joint; Shift-drag empty space to orbit." : `Voxel ${button.textContent.trim()} tool selected.`);
  });
  if (voxelModeColorInput) voxelModeColorInput.oninput = e => { color = e.target.value; syncColorInputs(color); renderPalette(); renderVoxelModePalette(); saveEditorPreferences(); };
  if (voxelModeMaterialSelect) voxelModeMaterialSelect.onchange = event => { voxelModel().activeMaterial = VOXEL_MODE_MATERIALS.includes(event.target.value) ? event.target.value : "matte"; saveLocal(); setStatus(`${voxelModeMaterialSelect.options[voxelModeMaterialSelect.selectedIndex].text} voxel material selected.`); };
  if (voxelModeRendererSelect) voxelModeRendererSelect.onchange = event => { voxelModel().renderer = event.target.value === "canvas" ? "canvas" : "webgl"; renderVoxelMode(); saveLocal(); setStatus(voxelModel().renderer === "webgl" ? "GPU voxel renderer selected with Canvas fallback." : "Canvas voxel renderer selected."); };
  if (voxelModeProjectionSelect) voxelModeProjectionSelect.onchange = event => { voxelModel().projection = event.target.value === "perspective" ? "perspective" : "orthographic"; renderVoxelMode(); saveLocal(); setStatus(`${voxelModeProjectionSelect.options[voxelModeProjectionSelect.selectedIndex].text} voxel projection selected.`); };












  if (voxelModeLightingSelect) voxelModeLightingSelect.onchange = event => { applyVoxelModeLightingPreset(event.target.value); setStatus(`${voxelModeLightingSelect.options[voxelModeLightingSelect.selectedIndex].text} voxel lighting selected.`); };
  if (voxelModeLightYawInput) voxelModeLightYawInput.oninput = event => { voxelModel().lightYaw = Number(event.target.value) || 0; if (voxelModeLightYawOutput) voxelModeLightYawOutput.value = `${Math.round(voxelModel().lightYaw)}°`; drawVoxelModePreview(); };
  if (voxelModeLightYawInput) voxelModeLightYawInput.onchange = () => saveLocal();
  if (voxelModeLightPitchInput) voxelModeLightPitchInput.oninput = event => { voxelModel().lightPitch = Number(event.target.value) || 0; if (voxelModeLightPitchOutput) voxelModeLightPitchOutput.value = `${Math.round(voxelModel().lightPitch)}°`; drawVoxelModePreview(); };
  if (voxelModeLightPitchInput) voxelModeLightPitchInput.onchange = () => saveLocal();
  if (voxelModeAmbientInput) voxelModeAmbientInput.oninput = event => { voxelModel().ambient = Math.max(5, Math.min(Number(event.target.value) || 42, 100)); if (voxelModeAmbientOutput) voxelModeAmbientOutput.value = `${Math.round(voxelModel().ambient)}%`; drawVoxelModePreview(); };
  if (voxelModeAmbientInput) voxelModeAmbientInput.onchange = () => saveLocal();
  [[voxelModeAoInput, "ambientOcclusion"], [voxelModeShadowsInput, "floorShadow"], [voxelModeFloorModeInput, "groundPlane"], [voxelModeFogInput, "depthFog"], [voxelModeFourViewInput, "fourView"], [voxelModeAxesInput, "showAxes"]].forEach(([input, key]) => { if (input) input.onchange = () => { voxelModel()[key] = input.checked; syncVoxelModeControls(); renderVoxelMode(); saveLocal(); }; });
  if (voxelModeOutlineSelect) voxelModeOutlineSelect.onchange = event => { voxelModel().outlineMode = ["all", "soft", "none"].includes(event.target.value) ? event.target.value : "all"; drawVoxelModePreview(); saveLocal(); };
  if (voxelModeBrushSizeInput) voxelModeBrushSizeInput.oninput = e => { voxelModel().brushSize = Math.max(1, Math.min(Number(e.target.value) || 1, 6)); syncVoxelModeControls(); saveLocal(); };
  if (voxelModeBrushDepthInput) voxelModeBrushDepthInput.oninput = e => { voxelModel().brushDepth = Math.max(1, Math.min(Number(e.target.value) || 1, 12)); syncVoxelModeControls(); drawVoxelModeSlice(); saveLocal(); };
  if (voxelModeShapeFillSelect) voxelModeShapeFillSelect.onchange = () => { voxelModel().shapeStyle = voxelModeShapeFillSelect.value === "hollow" ? "hollow" : "filled"; syncVoxelModeControls(); saveLocal(); };
  if (voxelModeShapeWallInput) voxelModeShapeWallInput.onchange = () => { voxelModel().shapeWall = Math.max(1, Math.min(Math.round(Number(voxelModeShapeWallInput.value) || 1), 8)); syncVoxelModeControls(); saveLocal(); };
  if (voxelModeCylinderAxisSelect) voxelModeCylinderAxisSelect.onchange = () => { voxelModel().cylinderAxis = ["x", "y", "z"].includes(voxelModeCylinderAxisSelect.value) ? voxelModeCylinderAxisSelect.value : "y"; saveLocal(); };
  if (voxelModeGridInput) voxelModeGridInput.onchange = () => { voxelModel().showGrid = voxelModeGridInput.checked; drawVoxelModeSlice(); saveLocal(); };
  if (voxelModeMirrorXInput) voxelModeMirrorXInput.onchange = () => { voxelModel().mirrorX = voxelModeMirrorXInput.checked; syncVoxelModeControls(); saveLocal(); setStatus(voxelModeMirrorXInput.checked ? "Voxel Mirror X on." : "Voxel Mirror X off."); };
  if (voxelModeMirrorYInput) voxelModeMirrorYInput.onchange = () => { voxelModel().mirrorY = voxelModeMirrorYInput.checked; syncVoxelModeControls(); saveLocal(); setStatus(voxelModeMirrorYInput.checked ? "Voxel Mirror Y on." : "Voxel Mirror Y off."); };
  if (voxelModeMirrorZInput) voxelModeMirrorZInput.onchange = () => { voxelModel().mirrorZ = voxelModeMirrorZInput.checked; syncVoxelModeControls(); saveLocal(); setStatus(voxelModeMirrorZInput.checked ? "Voxel Mirror Z on." : "Voxel Mirror Z off."); };
  if (voxelModeGhostInput) voxelModeGhostInput.onchange = () => { voxelModel().ghostSlices = voxelModeGhostInput.checked; drawVoxelModeSlice(); saveLocal(); setStatus(voxelModeGhostInput.checked ? "Nearby slices shown." : "Nearby slices hidden."); };
  if (voxelModeOpenImportBoundsInput) voxelModeOpenImportBoundsInput.onchange = () => {
    const enabled = voxelModeOpenImportBoundsInput.checked;
    voxelModel().openImportBounds = enabled;
    if (enabled && expandVoxelModeToOpenImportBounds()) {
      const model = voxelModel();
      setStatus(`Open import bounds on: expanded the current Voxel Mode model to ${model.width} × ${model.height} × ${model.depth}.`);
      return;
    }
    saveLocal();
    setStatus(enabled ? "Open import bounds on: Voxel Preview imports keep the full Base Mode grid editable." : "Open import bounds off: Voxel Preview imports use tight model bounds.");
  };
  if (voxelModePlaneSelect) voxelModePlaneSelect.onchange = e => {
    const model = voxelModel();
    model.activePlane = ["xy", "xz", "yz"].includes(e.target.value) ? e.target.value : "xy";
    model.activeSlice = Math.min(model.activeSlice, voxelModeSliceMax(model.activePlane));
    rememberVoxelModeViewCanvas(model);
    renderVoxelMode();
    saveLocal();
  };
  if (voxelModeSliceInput) voxelModeSliceInput.oninput = e => setVoxelModeSlice(Number(e.target.value) || 0);
  if (voxelModeSlicePrevBtn) voxelModeSlicePrevBtn.onclick = () => moveVoxelModeSlice(-1);
  if (voxelModeSliceNextBtn) voxelModeSliceNextBtn.onclick = () => moveVoxelModeSlice(1);
  if (voxelModeSlicePrevFilledBtn) voxelModeSlicePrevFilledBtn.onclick = () => moveVoxelModeOccupiedSlice(-1);
  if (voxelModeSliceNextFilledBtn) voxelModeSliceNextFilledBtn.onclick = () => moveVoxelModeOccupiedSlice(1);
  if (voxelModeResizeBtn) voxelModeResizeBtn.onclick = resizeVoxelModeModel;
  if (voxelModeClearBtn) voxelModeClearBtn.onclick = clearVoxelModeModel;
  if (voxelModeCleanBtn) voxelModeCleanBtn.onclick = cleanVoxelModeModel;
  if (voxelModeCenterOriginBtn) voxelModeCenterOriginBtn.onclick = centerVoxelModeOrigin;
  if (voxelModeCopySelectionBtn) voxelModeCopySelectionBtn.onclick = copyVoxelModeSelection;
  if (voxelModeDuplicateSelectionBtn) voxelModeDuplicateSelectionBtn.onclick = duplicateVoxelModeSelection;
  if (voxelModeSelectConnectedBtn) voxelModeSelectConnectedBtn.onclick = selectConnectedVoxelModeCubes;
  if (voxelModeSelectColorBtn) voxelModeSelectColorBtn.onclick = selectVoxelModeColor;
  if (voxelModePasteSelectionBtn) voxelModePasteSelectionBtn.onclick = pasteVoxelModeSelection;
  if (voxelModeDeleteSelectionBtn) voxelModeDeleteSelectionBtn.onclick = deleteVoxelModeSelection;
  if (voxelModeRecolorSelectionBtn) voxelModeRecolorSelectionBtn.onclick = recolorVoxelModeSelection;
  if (voxelModeClearSelectionBtn) voxelModeClearSelectionBtn.onclick = clearVoxelModeSelection;
  if (voxelModeSelectAllBtn) voxelModeSelectAllBtn.onclick = selectAllVoxelModeCubes;
  if (voxelModeNudgeColNegBtn) voxelModeNudgeColNegBtn.onclick = () => nudgeVoxelModeSelectionAxis("col", -1);
  if (voxelModeNudgeColPosBtn) voxelModeNudgeColPosBtn.onclick = () => nudgeVoxelModeSelectionAxis("col", 1);
  if (voxelModeNudgeRowNegBtn) voxelModeNudgeRowNegBtn.onclick = () => nudgeVoxelModeSelectionAxis("row", -1);
  if (voxelModeNudgeRowPosBtn) voxelModeNudgeRowPosBtn.onclick = () => nudgeVoxelModeSelectionAxis("row", 1);
  if (voxelModeNudgeSliceNegBtn) voxelModeNudgeSliceNegBtn.onclick = () => nudgeVoxelModeSelectionAxis("slice", -1);
  if (voxelModeNudgeSlicePosBtn) voxelModeNudgeSlicePosBtn.onclick = () => nudgeVoxelModeSelectionAxis("slice", 1);
  if (voxelModeFlipXBtn) voxelModeFlipXBtn.onclick = () => flipVoxelModeSelection("x");
  if (voxelModeFlipYBtn) voxelModeFlipYBtn.onclick = () => flipVoxelModeSelection("y");
  if (voxelModeFlipZBtn) voxelModeFlipZBtn.onclick = () => flipVoxelModeSelection("z");
  if (voxelModeRotateSelectionBtn) voxelModeRotateSelectionBtn.onclick = rotateVoxelModeSelection;
  if (voxelModeScaleUpBtn) voxelModeScaleUpBtn.onclick = () => scaleVoxelModeSelection(2);
  if (voxelModeScaleDownBtn) voxelModeScaleDownBtn.onclick = () => scaleVoxelModeSelection(0.5);
  if (voxelModeTransformApplyBtn) voxelModeTransformApplyBtn.onclick = applyVoxelModeExactTransform;
  if (voxelModeMirrorCopyXBtn) voxelModeMirrorCopyXBtn.onclick = () => mirrorCopyVoxelModeSelection("x");
  if (voxelModeMirrorCopyYBtn) voxelModeMirrorCopyYBtn.onclick = () => mirrorCopyVoxelModeSelection("y");
  if (voxelModeMirrorCopyZBtn) voxelModeMirrorCopyZBtn.onclick = () => mirrorCopyVoxelModeSelection("z");
  if (voxelModeSaveStampBtn) voxelModeSaveStampBtn.onclick = saveVoxelModeSelectionStamp;
  if (voxelModePasteStampBtn) voxelModePasteStampBtn.onclick = pasteVoxelModeStamp;
  if (voxelModeDeleteStampBtn) voxelModeDeleteStampBtn.onclick = deleteVoxelModeStamp;
  if (voxelModeStampSelect) voxelModeStampSelect.onchange = updateVoxelModeSelectionControls;

  if (voxelModePartAddBtn) voxelModePartAddBtn.onclick = () => addVoxelModePart(false);
  if (voxelModePartFromSelectionBtn) voxelModePartFromSelectionBtn.onclick = () => addVoxelModePart(true);
  if (voxelModePartDuplicateBtn) voxelModePartDuplicateBtn.onclick = duplicateVoxelModePart;
  if (voxelModePartSoloBtn) voxelModePartSoloBtn.onclick = toggleVoxelModeSoloPart;
  if (voxelModePartDeleteBtn) voxelModePartDeleteBtn.onclick = deleteVoxelModePart;
  if (voxelModePartAssignBtn) voxelModePartAssignBtn.onclick = assignVoxelModeSelectionToPart;
  if (voxelModePartSelectBtn) voxelModePartSelectBtn.onclick = selectVoxelModePartVoxels;
  if (voxelModePartPivotSelectionBtn) voxelModePartPivotSelectionBtn.onclick = setVoxelModePartPivotFromSelection;
  if (voxelModePartResetPoseBtn) voxelModePartResetPoseBtn.onclick = resetVoxelModePartPose;
  if (voxelModeBoneDrawBtn) voxelModeBoneDrawBtn.onclick = toggleVoxelModeBoneDraw;
  if (voxelModeBoneEditBtn) voxelModeBoneEditBtn.onclick = () => toggleVoxelModeBoneEdit();
  if (voxelModeBoneFinishBtn) voxelModeBoneFinishBtn.onclick = () => finishVoxelModeBoneChain(false);
  if (voxelModeBoneAddBtn) voxelModeBoneAddBtn.onclick = addVoxelModeBone;
  if (voxelModeBoneExtrudeBtn) voxelModeBoneExtrudeBtn.onclick = beginVoxelModeBoneExtrude;
  if (voxelModeBoneInsertBtn) voxelModeBoneInsertBtn.onclick = insertVoxelModeBoneJoint;
  if (voxelModeBoneDissolveBtn) voxelModeBoneDissolveBtn.onclick = dissolveVoxelModeBone;
  if (voxelModeBoneParentSelect) voxelModeBoneParentSelect.onchange = reparentVoxelModeBone;
  [voxelModeJointXInput, voxelModeJointYInput, voxelModeJointZInput].forEach(input => { if (input) input.onchange = readVoxelModeJointFields; });
  if (voxelModeBindNearestBtn) voxelModeBindNearestBtn.onclick = autoBindVoxelModeArmature;
  if (voxelModeBindPaintBtn) voxelModeBindPaintBtn.onclick = toggleVoxelModeBindPaint;
  if (voxelModeWeightPaintBtn) voxelModeWeightPaintBtn.onclick = toggleVoxelModeWeightPaint; if (voxelModeWeightClearBtn) voxelModeWeightClearBtn.onclick = clearVoxelModePaintedWeights; [voxelModeWeightValueInput, voxelModeWeightStrengthInput, voxelModeWeightBrushInput].forEach(input => { if (input) input.oninput = updateVoxelModeWeightControls; });
  if (voxelModeBindingViewInput) voxelModeBindingViewInput.onchange = () => setVoxelModeBindingView(voxelModeBindingViewInput.checked);
  [voxelModeBoneNameInput, voxelModeBoneRadiusInput, voxelModeBoneRollInput, voxelModeBoneDeformInput].forEach(input => { if (input) input.onchange = voxelModeReadBoneFields; });
  if (voxelModeValidateRigBtn) voxelModeValidateRigBtn.onclick = validateVoxelModeArmature;
  if (voxelModeExportArmatureBtn) voxelModeExportArmatureBtn.onclick = () => runExportAction(exportVoxelModeBlenderScript, "Armature Export");
  [voxelModePartNameInput, voxelModePartParentSelect, voxelModePartVisibleInput, voxelModePartLockedInput, voxelModePartOpacityInput, voxelModeRigShowInput, voxelModeRigPreviewInput, voxelModePartPivotXInput, voxelModePartPivotYInput, voxelModePartPivotZInput].forEach(input => { if (input) input.onchange = voxelModeReadPartFields; });
  const voxelModePoseInputs = [voxelModePartMoveXInput, voxelModePartMoveYInput, voxelModePartMoveZInput, voxelModePartRotateXInput, voxelModePartRotateYInput, voxelModePartRotateZInput, voxelModePartScaleXInput, voxelModePartScaleYInput, voxelModePartScaleZInput];
  voxelModePoseInputs.forEach(input => {
    if (!input) return;
    input.addEventListener("focus", beginVoxelModePoseInput);
    input.addEventListener("input", previewVoxelModePartPose);
    input.addEventListener("change", commitVoxelModePartPose);
    input.addEventListener("blur", () => { if (voxelModePoseInputBefore) commitVoxelModePartPose(); });
  });
  if (voxelModeQuickPosePanel) {
    ["pointerdown", "pointermove", "pointerup", "pointercancel", "click", "dblclick"].forEach(type => voxelModeQuickPosePanel.addEventListener(type, event => event.stopPropagation()));
    voxelModeQuickPosePanel.addEventListener("wheel", event => event.stopPropagation(), { passive: true });
  }
  if (voxelModeQuickPoseBoneSelect) voxelModeQuickPoseBoneSelect.onchange = selectVoxelModeQuickPoseBone;
  if (voxelModeQuickPoseAxisSelect) voxelModeQuickPoseAxisSelect.onchange = updateVoxelModeQuickPoseControls;
  if (voxelModeQuickPoseRotationInput) {
    voxelModeQuickPoseRotationInput.addEventListener("pointerdown", beginVoxelModeQuickPose);
    voxelModeQuickPoseRotationInput.addEventListener("keydown", beginVoxelModeQuickPose);
    voxelModeQuickPoseRotationInput.addEventListener("input", previewVoxelModeQuickPose);
    voxelModeQuickPoseRotationInput.addEventListener("change", commitVoxelModeQuickPose);
  }
  if (voxelModeQuickPoseMinusBtn) voxelModeQuickPoseMinusBtn.onclick = () => stepVoxelModeQuickPose(-15);
  if (voxelModeQuickPosePlusBtn) voxelModeQuickPosePlusBtn.onclick = () => stepVoxelModeQuickPose(15);
  if (voxelModeQuickPoseResetBtn) voxelModeQuickPoseResetBtn.onclick = resetVoxelModeQuickPose;
  const poseActivate = document.getElementById("voxel-pose-activate");
  if (poseActivate) poseActivate.onclick = () => { activateVoxelModeTab("rig", voxelModePoseModeActive() ? "parts" : "pose"); drawVoxelModePreview(); };
  for (const id of ["voxel-pose-drag-action", "voxel-pose-grab-axis"]) {
    const field = document.getElementById(id);
    if (field) field.onchange = () => activateVoxelModeTab("rig", "pose");
  }
  const poseGizmo = document.getElementById("voxel-pose-gizmo");
  if (poseGizmo) poseGizmo.onchange = () => { if (poseGizmo.checked) activateVoxelModeTab("rig", "pose"); drawVoxelModePreview(); };
  const mirrorBranch = document.getElementById("voxel-mirror-branch");
  if (mirrorBranch) mirrorBranch.onclick = mirrorVoxelModeBranch;
  const flipPose = document.getElementById("voxel-flip-pose");
  if (flipPose) flipPose.onclick = flipVoxelModePose;
  bindVoxelModeIkControls();
  if (voxelModeDeformationSelect) voxelModeDeformationSelect.onchange = () => {
    const before = cloneVoxelModeModel();
    voxelModel().deformationMode = voxelModeDeformationSelect.value === "rigid" ? "rigid" : "smooth";
    invalidateVoxelModePreviewBlocks();
    pushVoxelModeSnapshotHistory(before);
    drawVoxelModeSlice();
    drawVoxelModePreview();
    saveLocal();
    setStatus(voxelModel().deformationMode === "smooth" ? "Smooth Bend is on. Vertices near connected joints blend between bones." : "Rigid Cubes is on. Every voxel follows one bone without bending.");
  };
  if (voxelModePartList) voxelModePartList.addEventListener("keydown", event => {
    if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const parts = voxelModeParts();
    if (!parts.length) return;
    let index = Math.max(0, parts.findIndex(part => part.id === voxelModel().activePartId));
    if (event.key === "ArrowUp") index = Math.max(0, index - 1);
    if (event.key === "ArrowDown") index = Math.min(parts.length - 1, index + 1);
    if (event.key === "Home") index = 0;
    if (event.key === "End") index = parts.length - 1;
    voxelModel().activePartId = parts[index].id;
    const bone = voxelModeBoneByPartId(parts[index].id);
    if (bone) voxelModeArmature().activeBoneId = bone.id;
    renderVoxelModePartControls();
    drawVoxelModeSlice();
    drawVoxelModePreview();
    saveLocal();
    event.currentTarget.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  });
  if (voxelModeBoneList) voxelModeBoneList.addEventListener("keydown", event => {
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const armature = voxelModeArmature();
    const bones = armature.bones;
    if (!bones.length) return;
    let index = Math.max(0, bones.findIndex(bone => bone.id === armature.activeBoneId));
    if (["ArrowUp", "ArrowLeft"].includes(event.key)) index = Math.max(0, index - 1);
    if (["ArrowDown", "ArrowRight"].includes(event.key)) index = Math.min(bones.length - 1, index + 1);
    if (event.key === "Home") index = 0;
    if (event.key === "End") index = bones.length - 1;
    armature.activeBoneId = bones[index].id;
    armature.activeJointId = bones[index].tailJointId;
    voxelModel().activePartId = bones[index].partId;
    renderVoxelModePartControls();
    drawVoxelModeSlice();
    drawVoxelModePreview();
    saveLocal();
    event.currentTarget.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  });

  if (voxelModeImportAnimationBtn) voxelModeImportAnimationBtn.onclick = importVoxelModeAnimationFromFrames;
  if (voxelModeReverseAnimationBtn) voxelModeReverseAnimationBtn.onclick = reverseVoxelModeAnimation;
  if (voxelBaseCaptureBtn) voxelBaseCaptureBtn.onclick = captureVoxelPoseToBase;
  if (voxelModePoseSaveBtn) voxelModePoseSaveBtn.onclick = saveVoxelModePose;
  if (voxelModePoseApplyBtn) voxelModePoseApplyBtn.onclick = applyVoxelModePose;
  if (voxelModePoseDeleteBtn) voxelModePoseDeleteBtn.onclick = deleteVoxelModePose;
  if (voxelModePoseCopyBtn) voxelModePoseCopyBtn.onclick = copyVoxelModePose;
  if (voxelModePosePasteBtn) voxelModePosePasteBtn.onclick = pasteVoxelModePose;
  if (voxelModePoseMirrorBtn) voxelModePoseMirrorBtn.onclick = mirrorVoxelModePose;
  if (voxelModePoseSelect) voxelModePoseSelect.onchange = renderVoxelModePoseLibrary;
  if (voxelModePreviewAnimationBtn) voxelModePreviewAnimationBtn.onclick = toggleVoxelModeAnimationPreview;
  if (voxelModeExportAnimationBtn) voxelModeExportAnimationBtn.onclick = () => runExportAction(exportVoxelModeAnimationGIF, "Voxel Animation Export");
  if (voxelModeClearAnimationBtn) voxelModeClearAnimationBtn.onclick = clearVoxelModeAnimation;
  if (voxelModeFrameFirstBtn) voxelModeFrameFirstBtn.onclick = () => jumpVoxelModeAnimationFrame(0);
  if (voxelModeFramePrevBtn) voxelModeFramePrevBtn.onclick = () => moveVoxelModeAnimationFrame(-1);
  if (voxelModeFrameNextBtn) voxelModeFrameNextBtn.onclick = () => moveVoxelModeAnimationFrame(1);
  if (voxelModeFrameLastBtn) voxelModeFrameLastBtn.onclick = () => jumpVoxelModeAnimationFrame(voxelModeAnimationFrames().length - 1);
  if (voxelModeFrameAddBtn) voxelModeFrameAddBtn.onclick = addVoxelModeAnimationFrame;
  if (voxelModeFrameDuplicateBtn) voxelModeFrameDuplicateBtn.onclick = () => addVoxelModeAnimationFrame(true);
  if (voxelModeFrameCaptureBtn) voxelModeFrameCaptureBtn.onclick = captureVoxelModeAnimationFrame;
  const animationPoseToggle = document.getElementById("voxel-animation-pose-toggle");
  if (animationPoseToggle) animationPoseToggle.onclick = () => {
    if (voxelModeAnimationPlaying || voxelModePoseFastPreview) return setStatus("Stop playback or finish the drag first.");
    const active = animationPoseToggle.getAttribute("aria-pressed") !== "true";
    animationPoseToggle.setAttribute("aria-pressed", String(active));
    animationPoseToggle.classList.toggle("active", active);
    if (active) { prepareVoxelModePosePreview(); matchVoxelModeAnimationIk(); }
    voxelModeSelectPoseControl(null);
    drawVoxelModePreview();
    voxelModePreviewCanvas.focus?.({ preventScroll: true });
    setStatus(active ? "Animation Pose mode. Drag bones or IK controls, then press I to insert a pose key." : "Animation geometry tools restored.");
  };
  voxelModePoseKeyBtn?.addEventListener("click", insertVoxelModePoseKey);
  voxelModeExportBlenderAnimationBtn?.addEventListener("click", () => runExportAction(() => exportVoxelModeBlenderScript(true), "Blender Animation Export"));
  if (voxelModeFrameDeleteBtn) voxelModeFrameDeleteBtn.onclick = deleteVoxelModeAnimationFrame;
  if (voxelModeFrameLeftBtn) voxelModeFrameLeftBtn.onclick = () => reorderVoxelModeAnimationFrame(-1);
  if (voxelModeFrameRightBtn) voxelModeFrameRightBtn.onclick = () => reorderVoxelModeAnimationFrame(1);
  if (voxelModeFrameDurationInput) voxelModeFrameDurationInput.onchange = updateVoxelModeAnimationDuration;
  if (voxelModeDurationAllBtn) voxelModeDurationAllBtn.onclick = applyVoxelModeAnimationDurationToAll;
  if (voxelModeAnimationLoopSelect) voxelModeAnimationLoopSelect.onchange = updateVoxelModeAnimationSettings;
  if (voxelModeAnimationInterpolationSelect) voxelModeAnimationInterpolationSelect.onchange = updateVoxelModeAnimationSettings;
  bindVoxelModeCurveControls();
  document.getElementById("voxel-breakdown-insert")?.addEventListener("click", insertVoxelModeBreakdown);
  bindVoxelMotionTrailControls();
  if (voxelModeAnimationSpeedSelect) voxelModeAnimationSpeedSelect.onchange = updateVoxelModeAnimationSettings;
  if (voxelModeAnimationExportScaleSelect) voxelModeAnimationExportScaleSelect.onchange = updateVoxelModeAnimationSettings;
  if (voxelModeAnimationOnionInput) voxelModeAnimationOnionInput.onchange = updateVoxelModeAnimationSettings;
  if (voxelModeAnimationAutoCaptureInput) voxelModeAnimationAutoCaptureInput.onchange = updateVoxelModeAnimationSettings;
  if (voxelModeAnimationOnionOpacityInput) voxelModeAnimationOnionOpacityInput.oninput = updateVoxelModeAnimationSettings;
  if (voxelModeTimeline) voxelModeTimeline.addEventListener("keydown", event => {
    if (event.altKey || event.ctrlKey || event.metaKey || !["ArrowLeft", "ArrowRight", "Home", "End", "Delete", "Backspace", " "].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === "ArrowLeft") moveVoxelModeAnimationFrame(-1);
    else if (event.key === "ArrowRight") moveVoxelModeAnimationFrame(1);
    else if (event.key === "Home") jumpVoxelModeAnimationFrame(0);
    else if (event.key === "End") jumpVoxelModeAnimationFrame(voxelModeAnimationFrames().length - 1);
    else if (event.key === "Delete" || event.key === "Backspace") deleteVoxelModeAnimationFrame();
    else if (event.key === " ") toggleVoxelModeAnimationPreview();
  });
  if (voxelModeArrayBtn) voxelModeArrayBtn.onclick = applyVoxelModeArrayModifier;
  if (voxelModeRadialBtn) voxelModeRadialBtn.onclick = applyVoxelModeRadialModifier;
  if (voxelModeNoiseBtn) voxelModeNoiseBtn.onclick = applyVoxelModeNoiseModifier;
  if (voxelModeHollowBtn) voxelModeHollowBtn.onclick = applyVoxelModeHollowModifier;
  [voxelModeArrayAxisSelect, voxelModeArrayCountInput, voxelModeArraySpacingInput, voxelModeRadialCountInput, voxelModeNoiseAmountInput, voxelModeHollowThicknessInput].forEach(input => {
    if (!input) return;
    input.addEventListener("input", refreshVoxelModeModifierPreview);
    input.addEventListener("change", refreshVoxelModeModifierPreview);
  });
  document.addEventListener("pixelbug:voxel-workspace-opened", event => { if (event.detail?.name === "modifiers") refreshVoxelModeModifierPreview(); });
  if (voxelModeFrameToSliceBtn) voxelModeFrameToSliceBtn.onclick = importActiveFrameToVoxelSlice;
  if (voxelModeSliceToFrameBtn) voxelModeSliceToFrameBtn.onclick = exportVoxelSliceToFrame;
  if (voxelModeUndoBtn) voxelModeUndoBtn.onclick = undoVoxelModeEdit;
  if (voxelModeRedoBtn) voxelModeRedoBtn.onclick = redoVoxelModeEdit;
  if (voxelModeImportPreviewBtn) voxelModeImportPreviewBtn.onclick = importVoxelPreviewToVoxelMode;
  if (voxelModeImportJsonBtn) voxelModeImportJsonBtn.onclick = importVoxelModeJSON;
  if (voxelModeExportPngBtn) voxelModeExportPngBtn.onclick = () => runExportAction(exportVoxelModePNG, "Voxel Preview Export");
  if (voxelModeExportSpinBtn) voxelModeExportSpinBtn.onclick = () => runExportAction(exportVoxelModeSpinGIF, "Voxel Spin Export");
  if (voxelModeExportAnimationSheetBtn) voxelModeExportAnimationSheetBtn.onclick = () => runExportAction(exportVoxelModeAnimationSheet, "Voxel Sheet Export");
  if (voxelModeExportAnimationJsonBtn) voxelModeExportAnimationJsonBtn.onclick = () => runExportAction(exportVoxelModeAnimationJSON, "Voxel Animation Data Export");
  if (voxelModeExportObjBtn) voxelModeExportObjBtn.onclick = () => runExportAction(exportVoxelModeOBJ, "Voxel OBJ Export");
  if (voxelModeExportGlbBtn) voxelModeExportGlbBtn.onclick = () => runExportAction(exportVoxelModeGLB, "Voxel GLB Export");
  if (voxelModeExportRiggedGlbBtn) voxelModeExportRiggedGlbBtn.onclick = () => runExportAction(exportVoxelModeBlenderScript, "Rigged Model Export");
  if (voxelModeExportVoxBtn) voxelModeExportVoxBtn.onclick = () => runExportAction(exportVoxelModeVOX, "VOX Export");
  if (voxelModeExportStlBtn) voxelModeExportStlBtn.onclick = () => runExportAction(exportVoxelModeSTL, "STL Export");
  if (voxelModeExportTransparentBtn) voxelModeExportTransparentBtn.onclick = () => runExportAction(exportVoxelModeTransparentPNG, "Transparent PNG Export");
  if (voxelModeExportJsonBtn) voxelModeExportJsonBtn.onclick = () => runExportAction(exportVoxelModeJSON, "Voxel Project Export");
  if (voxelModeExportMenu) {
    const exportButtons = Array.from(voxelModeExportMenu.querySelectorAll("button"));
    exportButtons.forEach(button => button.addEventListener("click", () => { voxelModeExportMenu.open = false; }));
    voxelModeExportMenu.addEventListener("keydown", event => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      voxelModeExportMenu.open = false;
      voxelModeExportMenu.querySelector("summary")?.focus();
    });
    document.addEventListener("pointerdown", event => {
      if (voxelModeExportMenu.open && !voxelModeExportMenu.contains(event.target)) voxelModeExportMenu.open = false;
    });
  }
  if (voxelPaintCanvas) {
    voxelPaintCanvas.addEventListener("pointerdown", beginVoxelModeStroke);
    voxelPaintCanvas.addEventListener("pointermove", moveVoxelModeStroke);
    voxelPaintCanvas.addEventListener("pointerup", endVoxelModeStroke);
    voxelPaintCanvas.addEventListener("pointercancel", endVoxelModeStroke);
    voxelPaintCanvas.addEventListener("pointerleave", endVoxelModeStroke);
  }
  if (voxelModePreviewCanvas) {
    voxelModePreviewCanvas.addEventListener("pointerdown", beginVoxelModePreviewInteraction);
    voxelModePreviewCanvas.addEventListener("pointermove", moveVoxelModePreviewInteraction);
    voxelModePreviewCanvas.addEventListener("pointerup", endVoxelModePreviewInteraction);
    voxelModePreviewCanvas.addEventListener("pointercancel", endVoxelModePreviewInteraction);
    voxelModePreviewCanvas.addEventListener("pointerleave", leaveVoxelModePreview);
    voxelModePreviewCanvas.addEventListener("contextmenu", event => event.preventDefault());
    voxelModePreviewCanvas.addEventListener("wheel", handleVoxelModePreviewWheel, { passive: false });
    voxelModePreviewCanvas.addEventListener("dblclick", event => { if (voxelModeBoneDraw.active) event.preventDefault(); else resetVoxelModeCamera(); });
  }
  if (voxelPaintCanvas) voxelPaintCanvas.addEventListener("wheel", handleVoxelModeSliceWheel, { passive: false });
  let resizeFrame = 0;
  if (typeof ResizeObserver !== "undefined") {
    const voxelModeCanvasObserver = new ResizeObserver(scheduleVoxelModeCanvasRender);
    if (voxelPaintCanvas) voxelModeCanvasObserver.observe(voxelPaintCanvas);
    if (voxelModePreviewCanvas) voxelModeCanvasObserver.observe(voxelModePreviewCanvas);
    if (voxelModeMultiView) voxelModeCanvasObserver.observe(voxelModeMultiView);
    const editorCanvasObserver = new ResizeObserver(() => {
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(() => {
        editorCanvasMetricsCache = "";
        drawCanvas();
      });
    });
    const editorFrame = canvas.closest(".canvas-frame");
    const editorStage = canvas.closest(".stage-panel");
    if (editorFrame) editorCanvasObserver.observe(editorFrame);
    if (editorStage) editorCanvasObserver.observe(editorStage);
  }
  window.addEventListener("resize", () => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      editorCanvasMetricsCache = "";
      drawCanvas();
      if (printMode) schedulePrintPreview();
      if (voxelModeScreen) renderVoxelMode();
      if (printPreviewOverlay && !printPreviewOverlay.hidden) scheduleLargePrintPreviewDraw();
    });
  });





  [voxelDepthInput, voxelScaleInput, voxelRotationXInput, voxelRotationYInput, voxelRotationZInput].forEach(input => input.oninput = () => { if (input === voxelDepthInput) invalidateVoxelGeometry(); scheduleVoxelPreview(); });
  voxelFloorInput.onchange = scheduleVoxelPreview;
  voxelMergeInput.onchange = () => { invalidateVoxelGeometry(); scheduleVoxelPreview(); };
  voxelDepthModeSelect.onchange = () => { invalidateVoxelGeometry(); scheduleVoxelPreview(); };
};
