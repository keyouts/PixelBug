const bindPlayEvents = () => {
  let voxelWorldCameraDrag = null;
  let playDrag = null;
  if (playCanvas) {
    playPreferencesPanel=playInputPreferences.mountPreferences(document,playPreferences,updatePlayPreferences,false,{host:$("#play-access-controls"),id:"play-access-fields",onOpen:()=>{playKeys={};}});
    playRunBtn.onclick = () => {
      try{setPlayRunning(!playRunning);}catch(error){
        try{setPlayRunning(false);}catch{playRunning=false;cancelAnimationFrame(playFrameRequest);setPlayAuthoringLocked(false);playRunBtn.textContent="Run";playRunBtn.setAttribute("aria-pressed","false");}
        setStatus("Play Mode could not start: "+String(error?.message||error).slice(0,180));
      }
    };
    if (playPauseBtn) playPauseBtn.onclick = () => setPlayPaused(!playPaused);
    if (playStepBtn) playStepBtn.onclick = () => { if (playRunning && playPaused && !playGameFinished) stepPlay(performance.now(), true); };
    if (dialogueInteractBtn) dialogueInteractBtn.onclick = () => playDialogueActive ? advanceDialogueRuntime() : runCharacterInteraction();
    playResetBtn.onclick = () => { setPlayRunning(false); resetPlayActor(); };
    playModeCenterBtn.onclick = centerPlayActor;
    if (playExportPngBtn) playExportPngBtn.onclick = () => runExportAction(exportPlayScenePNG, "Play Scene Export");
    if (playExportGifBtn) playExportGifBtn.onclick = () => runExportAction(exportPlaySceneGIF, "Play Animation Export");
    if (playExportGameBtn) playExportGameBtn.onclick = () => runExportAction(exportTinyPlayGame, "Tiny Game Export");
    if (playValidateBtn) playValidateBtn.onclick = () => validatePlayGame(true);
    if (playUndoBtn) playUndoBtn.onclick = () => $("#undo-btn")?.click();
    if (playRedoBtn) playRedoBtn.onclick = () => $("#redo-btn")?.click();
    playAddPropBtn.onclick = addPlayProp;
    if (!window.__pixelBugLayeredCharacterController) window.__pixelBugLayeredCharacterController = window.PixelBugPlayLayeredCharacterController.mount({
      frames:()=>state.frames, width:projectWidth, height:projectHeight, playMode:()=>state.playMode,
      isRunning:()=>playRunning, history:pushHistory, status:setStatus, save:saveLocal,
      captureScene:captureActivePlayScene,
      refresh:()=>{normalizeProject();renderAll({persist:false});renderPlayPanel();drawPlayScene();}
    });
    if (!window.__pixelBugVoxelRigEditor) window.__pixelBugVoxelRigEditor = window.PixelBugPlayVoxelRigEditor.mount({
      playMode:()=>state.playMode, isRunning:()=>playRunning, history:pushHistory, save:saveLocal,
      status:setStatus, refresh:()=>{renderPlayVoxelLibrary();drawPlayScene();saveLocal();}
    });
    if (!playCustomAssetImports) playCustomAssetImports = window.PixelBugPlayCustomAssetController.mount({
      core:window.PixelBugPlayCustomAssetImport,
      voxelAssets:window.PixelBugPlayVoxelAssets,voxelWorld:window.PixelBugPlayVoxelWorld,
      playMode:()=>state.playMode,frames:()=>state.frames,
      maxFrames:MAX_PROJECT_FRAMES,projectWidth,projectHeight,newLayer,
      isRunning:()=>playRunning,history:pushHistory,status:setStatus,save:saveLocal,
      captureScene:captureActivePlayScene,
      renderVoxelLibrary:renderPlayVoxelLibrary,
      selectVoxel:id=>{if(playVoxelAssetSelect)playVoxelAssetSelect.value=id;if(playVoxelLibrarySelect)playVoxelLibrarySelect.value=id;renderPlayVoxelPoseChoices();},
      setNextObjectFrame:index=>{if(playPropFrameSelect)playPropFrameSelect.value=String(index);},
      showPlay:()=>setPlayModeScreen(true),
      refresh:()=>{normalizeProject();renderAll({persist:false});renderPlayPanel();drawPlayScene();}
    });
    if (playVoxelCaptureBtn) playVoxelCaptureBtn.onclick = () => capturePlayVoxelAsset(false);
    if (playVoxelUpdateBtn) playVoxelUpdateBtn.onclick = () => capturePlayVoxelAsset(true);
    if (playVoxelDeleteBtn) playVoxelDeleteBtn.onclick = deletePlayVoxelAsset;
    if (playVoxelImportPartBtn) playVoxelImportPartBtn.onclick = () => importPlayVoxelParts(false);
    if (playVoxelImportAllPartsBtn) playVoxelImportAllPartsBtn.onclick = () => importPlayVoxelParts(true);
    if (playVoxelBackgroundSelect) playVoxelBackgroundSelect.onchange = () => { pushHistory(); state.playMode.voxelBackgroundAssetId = playVoxelBackgroundSelect.value; captureActivePlayScene(); drawPlayScene(); saveLocal(); };
    if (playVoxelBackgroundYawSelect) playVoxelBackgroundYawSelect.onchange = () => { pushHistory(); state.playMode.voxelBackgroundYaw = window.PixelBugPlayVoxelAssets.quarterTurn(playVoxelBackgroundYawSelect.value); captureActivePlayScene(); drawPlayScene(); saveLocal(); };
    if (playVoxelLibrarySelect) playVoxelLibrarySelect.onchange = () => { playVoxelAssetSelect.value = playVoxelLibrarySelect.value; playVoxelAssetSelect.onchange?.(); };
    if (playVoxelPlaceBtn) playVoxelPlaceBtn.onclick = () => {
      if (!playVoxelAssetSelect.value) return setStatus("Select or import a voxel model before placing it.");
      addPlayProp();
      setStatus("Placed a reusable voxel instance. Open Objects to edit position, pose, and collision.");
    };
    if (playVoxelObjectToolsBtn) playVoxelObjectToolsBtn.onclick = () => window.PixelBugPlayWorkspaces?.open?.("objects");
    if (playVoxelActorSelect) playVoxelActorSelect.onchange = () => { pushHistory(); state.playMode.voxelActorAssetId = playVoxelActorSelect.value; ["voxelIdlePoseId", "voxelWalkPoseId", "voxelJumpPoseId", "voxelIdlePoseClip", "voxelWalkPoseClip"].forEach(field => { state.playMode[field] = ""; }); captureActivePlayScene(); renderPlayVoxelActorChoices(); drawPlayScene(); saveLocal(); };
    [[playVoxelIdleSelect, "voxelIdlePoseId"], [playVoxelWalkSelect, "voxelWalkPoseId"], [playVoxelJumpSelect, "voxelJumpPoseId"]].forEach(([select, field]) => { if (select) select.onchange = () => { pushHistory(); state.playMode[field] = select.value; drawPlayScene(); saveLocal(); }; });
    if (playVoxelAssetSelect) playVoxelAssetSelect.onchange = () => {
      if (playVoxelLibrarySelect) playVoxelLibrarySelect.value = playVoxelAssetSelect.value;
      renderPlayVoxelPoseChoices();
      if (playVoxelNameInput) playVoxelNameInput.value = state.playMode.voxelAssets.find(asset => asset.id === playVoxelAssetSelect.value)?.name || "";
      if (playVoxelUpdateBtn) playVoxelUpdateBtn.disabled = !playVoxelAssetSelect.value;
      if (playVoxelDeleteBtn) playVoxelDeleteBtn.disabled = !playVoxelAssetSelect.value;
    };
    if (playVoxelApplyBtn) playVoxelApplyBtn.onclick = () => {
      const prop = state.playMode.props[selectedPlayProp];
      if (!prop) { setStatus("Select a placed object to apply the chosen asset and rotation."); return; }
      pushHistory();
      prop.voxelAssetId = playVoxelAssetSelect?.value || "";
      prop.voxelYaw = window.PixelBugPlayVoxelAssets.quarterTurn(playVoxelYawSelect?.value);
      prop.voxelPoseId = playVoxelPoseSelect?.value || "";
      renderPlayPropList(); drawPlayScene(); saveLocal();
      setStatus("Selected object's asset and rotation updated.");
    };
    if (playCreateNodeTriggerBtn) playCreateNodeTriggerBtn.onclick = createNodeTriggerForSelectedProp;
    if (playGameplayAddBtn) playGameplayAddBtn.onclick = addGameplayComponent;
    if (playGameplayLoadBtn) playGameplayLoadBtn.onclick = loadSelectedGameplayPiece;
    if (playGameplayUpdateBtn) playGameplayUpdateBtn.onclick = updateSelectedGameplayPiece;
    playUseActiveBtn.onclick = () => { playPropFrameSelect.value = String(state.activeFrame); if (!applySelectedPlayPropFrame()) setStatus("Current Base drawing selected for the next 2D object. Click Place Object to add it."); };
    const useBasePlayer = document.getElementById("play-player-from-base");
    if (useBasePlayer) useBasePlayer.onclick = () => {
      if (playRunning) return setStatus("Stop the game before editing the player sprite.");
      pushHistory();
      if (!window.PixelBugPlaySpriteSourceController.selectPlayerFrame(state.playMode, state.activeFrame, state.frames.length)) return;
      captureActivePlayScene();
      renderPlayPanel(); drawPlayScene(); saveLocal();
      const message = `Base drawing frame ${state.activeFrame + 1} is set for Idle, Walk, and Jump. Directional animation clips can take precedence.`;
      const status = document.getElementById("play-player-source-status");
      if (status) status.textContent = message;
      setStatus(message);
    };
    playDeletePropBtn.onclick = deleteSelectedPlayProp;
    if (playDuplicatePropBtn) playDuplicatePropBtn.onclick = duplicateSelectedPlayProp;
    if (playPropBackBtn) playPropBackBtn.onclick = () => moveSelectedPlayPropOrder(-1);
    if (playPropFrontBtn) playPropFrontBtn.onclick = () => moveSelectedPlayPropOrder(1);
    if (playToggleCollisionBtn) playToggleCollisionBtn.onclick = toggleSelectedPlayPropCollision;
    playClearPropsBtn.onclick = () => { pushHistory(); state.playMode.props = []; selectedPlayProp = -1; renderPlayPanel(); drawPlayScene(); saveLocal(); setStatus("Play Mode scene cleared."); };
    if (playSceneSelect) playSceneSelect.onchange = () => switchPlayScene(playSceneSelect.value);
    if (playSceneNameInput) playSceneNameInput.onchange = renameActivePlayScene;
    if (playSceneAddBtn) playSceneAddBtn.onclick = () => addPlayScene(false);
    if (playSceneDuplicateBtn) playSceneDuplicateBtn.onclick = () => addPlayScene(true);
    if (playSceneDeleteBtn) playSceneDeleteBtn.onclick = deleteActivePlayScene;
    $("#play-scene-earlier").onclick = () => moveActivePlayScene(-1);
    $("#play-scene-later").onclick = () => moveActivePlayScene(1);
    if (!window.PixelBugAudioStudio && playAudioFileInput) playAudioFileInput.onchange = event => { loadSceneAudio(event.target.files?.[0]); event.target.value = ""; };
    if (!window.PixelBugAudioStudio && playAudioVolumeInput) playAudioVolumeInput.oninput = () => { state.playMode.audio.volume = Math.max(0, Math.min(Number(playAudioVolumeInput.value) || 0, 1)); captureActivePlayScene(); if (playAudioElement) playAudioElement.volume = state.playMode.audio.volume; saveLocal(); };
    if (!window.PixelBugAudioStudio && playAudioClearBtn) playAudioClearBtn.onclick = () => { pushHistory(); state.playMode.audio = { assetId: "", name: "", dataUrl: "", volume: Number(playAudioVolumeInput?.value) || 0.7, loop: true }; captureActivePlayScene(); stopPlayAudio(); renderPlaySceneManager(); saveLocal(); setStatus("Scene audio cleared."); };
    if (playInventoryAddBtn) playInventoryAddBtn.onclick = addInventoryItem;
    if (playInventoryInput) playInventoryInput.onkeydown = event => { if (event.key === "Enter") { event.preventDefault(); addInventoryItem(); } };
    if (playCheckpointSaveBtn) playCheckpointSaveBtn.onclick = setPlayNodeCheckpoint;
    if (playPrefabSaveBtn) playPrefabSaveBtn.onclick = saveSelectedPlayPrefab;
    playIdleFrameSelect.onchange = e => { pushHistory(); state.playMode.idleFrame = Number(e.target.value) || 0; drawPlayScene(); saveLocal(); };
    playWalkFrameSelect.onchange = e => { pushHistory(); state.playMode.walkFrame = Number(e.target.value) || 0; drawPlayScene(); saveLocal(); };
    playJumpFrameSelect.onchange = e => { pushHistory(); state.playMode.jumpFrame = Number(e.target.value) || 0; drawPlayScene(); saveLocal(); };
    for (const [element, key] of [[playRunFrameSelect, "runFrame"], [playRiseFrameSelect, "riseFrame"], [playFallFrameSelect, "fallFrame"]]) {
      if (element) element.onchange = () => { pushHistory(); state.playMode[key] = element.value === "" ? null : Number(element.value); drawPlayScene(); saveLocal(); };
    }
    for (const [element, key] of [[playIdleClipInput, "idleClip"], [playRunClipInput, "runClip"], [playLeftClipInput, "leftClip"], [playRightClipInput, "rightClip"], [playUpClipInput, "upClip"], [playDownClipInput, "downClip"]]) {
      if (element) element.onchange = () => { pushHistory(); state.playMode[key] = window.PixelBugPlayRuntimeCore.parseClip(element.value, state.frames.length).join(","); element.value = state.playMode[key]; captureActivePlayScene(); drawPlayScene(); saveLocal(); playAnimationTimeline?.render(); };
    }
    window.PixelBugPlayAnimationEditor.bind(playExtraAnimationInputs,{
      history:pushHistory,mode:()=>state.playMode,frameCount:()=>state.frames.length,
      core:window.PixelBugPlayRuntimeCore,
      changed:()=>{captureActivePlayScene();drawPlayScene();saveLocal();playAnimationTimeline?.render();}
    });
    playAnimationTimeline = window.PixelBugPlayAnimationTimeline.mount({
      root:document.querySelector("#play-directional-animation-timeline"),mode:()=>state.playMode,
      core:window.PixelBugPlayRuntimeCore,frameCanvas,frameCount:()=>state.frames.length,
      activeFrame:()=>state.activeFrame,history:pushHistory,
      changed:()=>{captureActivePlayScene();drawPlayScene();saveLocal();}
    });
    if (playClipTicksInput) playClipTicksInput.onchange = () => { pushHistory(); state.playMode.clipFrameTicks = Math.max(2, Math.min(Number(playClipTicksInput.value) || 8, 60)); playClipTicksInput.value = String(state.playMode.clipFrameTicks); captureActivePlayScene(); saveLocal(); };
    [playSceneWidthInput, playSceneHeightInput, playGroundYInput, playWorldWidthInput].filter(Boolean).forEach(input => input.onchange = updatePlaySceneSettings);
    if (playPropFrameSelect) playPropFrameSelect.onchange = applySelectedPlayPropFrame;
    if (playBackgroundFrameSelect) playBackgroundFrameSelect.onchange = e => { pushHistory(); state.playMode.backgroundFrame = Number(e.target.value); normalizeProject(); drawPlayScene(); saveLocal(); setStatus("Play Mode background updated."); };
    if (playBackgroundScaleSelect) playBackgroundScaleSelect.onchange = e => { state.playMode.backgroundScale = e.target.value; normalizeProject(); drawPlayScene(); saveLocal(); };
    if (playGridOverBgInput) playGridOverBgInput.onchange = () => { state.playMode.showGridOverlay = playGridOverBgInput.checked; drawPlayScene(); saveLocal(); };
    if (playCameraFollowInput) playCameraFollowInput.onchange = () => { state.playMode.cameraFollow = playCameraFollowInput.checked; drawPlayScene(); saveLocal(); };
    if (playAutoScrollInput) playAutoScrollInput.onchange = () => { state.playMode.autoScroll = playAutoScrollInput.checked; saveLocal(); setStatus(state.playMode.autoScroll ? "Auto-scroll enabled." : "Auto-scroll disabled."); };
    if (playScrollSpeedInput) playScrollSpeedInput.oninput = () => { state.playMode.scrollSpeed = Math.max(0, Math.min(Number(playScrollSpeedInput.value) || 0, 20)); saveLocal(); };
    if (playMoveSpeedInput) playMoveSpeedInput.oninput = () => { state.playMode.moveSpeed = Math.max(0.25, Math.min(Number(playMoveSpeedInput.value) || 3, 20)); saveLocal(); };
    for (const [element, key] of [[playAccelerationInput, "acceleration"], [playFrictionInput, "friction"]]) {
      if (element) element.onchange = () => { pushHistory(); state.playMode[key] = Math.max(0, Math.min(Number(element.value) || 0, 120)); saveLocal(); };
    }
    if (playVariableJumpInput) playVariableJumpInput.onchange = () => { pushHistory(); state.playMode.variableJump = playVariableJumpInput.checked; saveLocal(); };
    if (playJumpStrengthInput) playJumpStrengthInput.oninput = () => { state.playMode.jumpStrength = Math.max(0.5, Math.min(Number(playJumpStrengthInput.value) || 8, 30)); saveLocal(); };
    if (playGravityInput) playGravityInput.oninput = () => { state.playMode.gravity = Math.max(0.05, Math.min(Number(playGravityInput.value) || 0.45, 4)); saveLocal(); };
    if (playObjectSnapSelect) playObjectSnapSelect.onchange = () => { state.playMode.objectSnap = [1, 4, 8, 16, 32].includes(Number(playObjectSnapSelect.value)) ? Number(playObjectSnapSelect.value) : 1; saveLocal(); setStatus(`Object movement snaps to ${state.playMode.objectSnap} pixel${state.playMode.objectSnap === 1 ? "" : "s"}.`); };
    if (playLayerFrameSelect) playLayerFrameSelect.onchange = () => { pushHistory(); updateSelectedPlayLayer(); setStatus("Play Mode visual layer updated."); };
    [playLayerScaleInput, playLayerParallaxInput, playLayerYInput, playLayerOpacityInput, playLayerRepeatInput, playLayerVisibleInput].filter(Boolean).forEach(input => {
      input.oninput = updateSelectedPlayLayer;
      input.onchange = updateSelectedPlayLayer;
    });
    if (playActorScaleInput) {
      const applyActorScale = () => {
        state.playMode.actorScale = Math.max(0.5, Math.min(Number(playActorScaleInput.value) || Number(state.playMode.actorScale) || 3, 32));
        normalizeProject();
        const ground = Math.max(32, Math.min(Number(state.playMode.groundY) || playCanvas.height - 48, playCanvas.height - 8));
        const actorMetrics = playActorMetrics(state.playMode.idleFrame);
        playActor.x = Math.max(0, Math.min(playWorldWidth() - actorMetrics.w, playActor.x));
        playActor.y = ground - actorMetrics.h;
        playActor.vy = 0;
        playActor.grounded = true;
        clampPlayCamera();
        drawPlayScene();
        saveLocal();
      };
      playActorScaleInput.oninput = applyActorScale;
      playActorScaleInput.onchange = applyActorScale;
    }
    [playPropXInput, playPropYInput, playPropScaleInput].filter(Boolean).forEach(input => input.oninput = () => {
      const prop = state.playMode.props[selectedPlayProp];
      if (prop) {
        prop.x = Number(playPropXInput.value) || 0;
        prop.y = Number(playPropYInput.value) || 0;
        prop.scale = Math.max(1, Math.min(Number(playPropScaleInput?.value) || playScale(), 16));
        renderPlayPropList();
        saveLocal();
      }
      schedulePlayDraw();
    });
    if (playPropDepthSelect) playPropDepthSelect.onchange = () => {
      const prop = state.playMode.props[selectedPlayProp];
      if (prop) { pushHistory(); prop.voxelInFront = playPropDepthSelect.value === "front"; renderPlayPropList(); drawPlayScene(); saveLocal(); }
    };
    if (playPropSolidInput) playPropSolidInput.onchange = () => {
      const prop = state.playMode.props[selectedPlayProp];
      if (prop) { pushHistory(); prop.solid = playPropSolidInput.checked; renderPlayPropList(); drawPlayScene(); saveLocal(); }
    };
    if (playPropOpenVariableInput) playPropOpenVariableInput.oninput = () => {
      const prop = state.playMode.props[selectedPlayProp];
      if (prop) { prop.openVariable = String(playPropOpenVariableInput.value || "").trim().slice(0, 32); renderPlayPropList(); drawPlayScene(); saveLocal(); }
    };
    if (playPropDialogueSelect) playPropDialogueSelect.onchange = () => {
      const prop = state.playMode.props[selectedPlayProp];
      if (prop) { pushHistory(); prop.dialogueCharacterId = playPropDialogueSelect.value; renderPlayPropList(); renderDialogueNodeTree(); drawPlayScene(); saveLocal(); }
    };
    if (playPropTargetSceneSelect) playPropTargetSceneSelect.onchange = () => {
      const prop = state.playMode.props[selectedPlayProp];
      if (prop) { pushHistory(); prop.targetSceneId = playPropTargetSceneSelect.value || ""; if (prop.targetSceneId) prop.solid = false; syncSelectedPlayPropControls(); renderPlayPropList(); drawPlayScene(); saveLocal(); }
    };
    [playPropTargetXInput, playPropTargetYInput].filter(Boolean).forEach(input => input.oninput = () => {
      const prop = state.playMode.props[selectedPlayProp];
      if (!prop) return;
      const value = input.value.trim() ? Math.max(0, Math.min(Number(input.value) || 0, input === playPropTargetXInput ? 20000 : 2160)) : null;
      if (input === playPropTargetXInput) prop.targetX = value;
      else prop.targetY = value;
      saveLocal();
    });
    if (playPropPrefabSelect) playPropPrefabSelect.onchange = () => {
      const prefab = state.playMode.prefabs.find(item => item.id === playPropPrefabSelect.value);
      const prop = state.playMode.props[selectedPlayProp];
      if (prop) { prop.prefabId = prefab?.id || ""; saveLocal(); return; }
      if (!prefab) return;
      playPropFrameSelect.value = String(prefab.prop.frame || 0);
      if (playVoxelAssetSelect) playVoxelAssetSelect.value = prefab.prop.voxelAssetId || "";
      if (playVoxelYawSelect) playVoxelYawSelect.value = String(prefab.prop.voxelYaw || 0);
      renderPlayVoxelPoseChoices(prefab.prop.voxelPoseId || "");
      playPropScaleInput.value = String(prefab.prop.scale || playScale());
      playPropSolidInput.checked = prefab.prop.solid !== false;
      playPropDialogueSelect.value = prefab.prop.dialogueCharacterId || "";
      if (playPropOpenVariableInput) playPropOpenVariableInput.value = prefab.prop.openVariable || "";
      playPropTargetSceneSelect.value = prefab.prop.targetSceneId || "";
      if (playPropTargetXInput) playPropTargetXInput.value = prefab.prop.targetX == null ? "" : String(prefab.prop.targetX);
      if (playPropTargetYInput) playPropTargetYInput.value = prefab.prop.targetY == null ? "" : String(prefab.prop.targetY);
      setStatus("Reusable object loaded for placement.");
    };
    if (playPropTriggerInput) playPropTriggerInput.oninput = () => {
      const prop = state.playMode.props[selectedPlayProp];
      if (prop) { prop.nodeTriggerId = normalizeNodeTriggerName(playPropTriggerInput.value, `prop-${selectedPlayProp + 1}`); renderPlayPropList(); window.PixelBugNodeEditor?.render?.(); saveLocal(); }
    };
    [playSceneNameInput, playBackgroundScaleSelect, playGridOverBgInput, playCameraFollowInput, playAutoScrollInput, playScrollSpeedInput, playMoveSpeedInput, playJumpStrengthInput, playGravityInput, playObjectSnapSelect, playLayerScaleInput, playLayerParallaxInput, playLayerYInput, playLayerOpacityInput, playLayerRepeatInput, playLayerVisibleInput, playActorScaleInput, playPropXInput, playPropYInput, playPropScaleInput, playPropOpenVariableInput, playPropTargetXInput, playPropTargetYInput, playPropPrefabSelect, playPropTriggerInput, characterNameInput, characterFrameSelect, characterPositionSelect, characterScaleInput, characterFlipInput, characterStartLineSelect, dialogueEnabledInput, dialogueCharacterSelect, dialogueSpeakerInput, dialogueFrameSelect, dialogueNextLineSelect, dialogueTextInput].forEach(wirePlayEditHistory);
    playCanvas.addEventListener("pointerdown", e => {
      if(isPlayVoxelWorld() && (playRunning || e.altKey || e.button===1)) {
        e.preventDefault();playCanvas.focus({preventScroll:true});
        voxelWorldCameraDrag={id:e.pointerId,x:e.clientX,y:e.clientY,editing:!playRunning,moved:false};
        playCanvas.classList.add("voxel-orbiting");playCanvas.setPointerCapture?.(e.pointerId);return;
      }
      if (playRunning) { playCanvas.focus({ preventScroll: true }); return; }
      if (state.playMode.worldType === "voxel3d") {
        paintPlayVoxelWorld(e);
        playCanvas.focus({ preventScroll: true });
        e.preventDefault();
        return;
      }
      const point = playCanvasPoint(e);
      const picked = pickPlayProp(point.x, point.y);
      if (picked >= 0) {
        selectedPlayProp = picked;
        const prop = state.playMode.props[picked];
        playDrag = { index: picked, offsetX: worldX(point.x) - prop.x, offsetY: point.y - prop.y, startX: prop.x, startY: prop.y, moved: false, history: false };
        syncSelectedPlayPropControls();
        renderPlayPropList();
        window.PixelBugNodeEditor?.render?.();
        drawPlayScene();
        playCanvas.setPointerCapture?.(e.pointerId);
        e.preventDefault();
        return;
      }
      playPropXInput.value = String(snapPlayCoordinate(worldX(point.x)));
      playPropYInput.value = String(snapPlayCoordinate(point.y));
      drawPlayScene();
    });
    playCanvas.addEventListener("pointermove", e => {
      if(voxelWorldCameraDrag && e.pointerId===voxelWorldCameraDrag.id) {
        const dx=e.clientX-voxelWorldCameraDrag.x,dy=e.clientY-voxelWorldCameraDrag.y;
        voxelWorldCameraDrag.x=e.clientX;voxelWorldCameraDrag.y=e.clientY;
        if(dx||dy){if(!voxelWorldCameraDrag.moved&&voxelWorldCameraDrag.editing)pushHistory();voxelWorldCameraDrag.moved=true;
          window.PixelBugPlayVoxelWorld.orbit(state.playMode.voxelWorld,dx*.012,dy*.008);
          drawPlayScene();}e.preventDefault();return;
      }
      if (state.playMode.worldType === "voxel3d") {
        if (!playRunning) {
          const world = state.playMode.voxelWorld;
          const point = playCanvasPoint(e);
          const y = Math.min(world.height-1,Math.max(0,Number(voxelWorldLayerInput?.value)||0));
          voxelWorldHoverCell = window.PixelBugPlayVoxelWorld.pick(world,point.x,point.y,playCanvas.width,playCanvas.height,y);
          if (e.buttons & 1) paintPlayVoxelWorld(e, true);
          else drawPlayScene();
        }
        return;
      }
      if (!playDrag) return;
      const prop = state.playMode.props[playDrag.index];
      if (!prop) return;
      const point = playCanvasPoint(e);
      const r = playPropRect(prop);
      const nextX = Math.max(0, Math.min(playWorldWidth() - r.w, snapPlayCoordinate(worldX(point.x) - playDrag.offsetX)));
      const nextY = Math.max(0, Math.min(playCanvas.height - r.h, snapPlayCoordinate(point.y - playDrag.offsetY)));
      if ((nextX !== prop.x || nextY !== prop.y) && !playDrag.history) { pushHistory(); playDrag.history = true; }
      prop.x = nextX; prop.y = nextY; playDrag.moved = playDrag.moved || nextX !== playDrag.startX || nextY !== playDrag.startY;
      syncSelectedPlayPropControls();
      schedulePlayDraw();
      e.preventDefault();
    });
    playCanvas.addEventListener("pointerup", e => {
      if(voxelWorldCameraDrag&&e.pointerId===voxelWorldCameraDrag.id){
        if(voxelWorldCameraDrag.moved&&voxelWorldCameraDrag.editing){captureActivePlayScene();saveLocal();finalizePendingHistory();renderPlayVoxelWorldControls();}
        voxelWorldCameraDrag=null;playCanvas.classList.remove("voxel-orbiting");playCanvas.releasePointerCapture?.(e.pointerId);return;
      }
      if (state.playMode.worldType === "voxel3d") { voxelWorldLastCell = ""; return; }
      if (!playDrag) return;
      if (playDrag.moved) { finalizePendingHistory(); renderPlayPropList(); saveLocal(); setStatus("Play Mode object moved."); } else if (playDrag.history) cancelPendingHistory();
      playDrag = null;
      playCanvas.releasePointerCapture?.(e.pointerId);
    });
    playCanvas.addEventListener("pointercancel", () => { voxelWorldCameraDrag=null;playCanvas.classList.remove("voxel-orbiting"); if (playDrag?.history) rollbackPendingHistory(); playDrag = null; voxelWorldLastCell = ""; });
    playCanvas.addEventListener("wheel", e => {
      if(!isPlayVoxelWorld())return;
      e.preventDefault();
      const world=state.playMode.voxelWorld;
      if(!playRunning)pushHistory();
      world.cellSize=Math.max(16,Math.min(64,Math.round(world.cellSize*(e.deltaY>0?.9:1.1))));
      if(!playRunning){captureActivePlayScene();saveLocal();renderPlayVoxelWorldControls();}
      drawPlayScene();
    },{passive:false});
    playCanvas.addEventListener("pointerleave", () => { if (isPlayVoxelWorld() && !playRunning) { voxelWorldHoverCell = null; drawPlayScene(); } });
    wirePlayVoxelWorldControls();
    resetPlayActor(false);
  }
};
