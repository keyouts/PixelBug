const {
  normalizeNodeTriggerName, nodeTriggerCount, characterInteractionNodeCount, selectedPlayPropTriggerOption,
  selectPlayPropForNodeTrigger, createCharacterInteractionNode, createNodeTriggerForSelectedProp,
  applySelectedPlayPropFrame, addGameplayComponent, loadSelectedGameplayPiece, updateSelectedGameplayPiece,
  addPlayProp, renderPlayPropList, toggleSelectedPlayPropCollision, deleteSelectedPlayProp,
  duplicateSelectedPlayProp, moveSelectedPlayPropOrder, nudgeSelectedPlayProp, wirePlayEditHistory,
  updatePlaySceneSettings, setPlayModeScreen
} = (() => {
  function normalizeNodeTriggerName(value, fallback) {
    return String(value || fallback || "prop-1").trim().replace(/\s+/g, "-").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32) || String(fallback || "prop-1");
  }
  function nodeTriggerCount(triggerId) {
    const nodes = state.playMode?.nodeEditor?.nodes;
    if (!Array.isArray(nodes)) return 0;
    return nodes.filter(node => node?.type === "eventTrigger" && String(node?.data?.trigger || "") === String(triggerId || "") && (!node.data?.sceneId || String(node.data.sceneId) === String(state.playMode.activeSceneId))).length;
  }
  function characterInteractionNodeCount(characterId) {
    const nodes = state.playMode?.nodeEditor?.nodes;
    if (!Array.isArray(nodes)) return 0;
    return nodes.filter(node => node?.type === "eventInteract" && String(node?.data?.character || "") === String(characterId || "") && (!node.data?.sceneId || String(node.data.sceneId) === String(state.playMode.activeSceneId))).length;
  }
  function selectedPlayPropTriggerOption() {
    if (selectedPlayProp < 0 && state.playMode?.props?.length) selectedPlayProp = state.playMode.props.length - 1;
    const prop = state.playMode?.props?.[selectedPlayProp];
    if (!prop) return null;
    const id = normalizeNodeTriggerName(prop.nodeTriggerId, `prop-${selectedPlayProp + 1}`);
    prop.nodeTriggerId = id;
    return { id, index: selectedPlayProp, frame: Number(prop.frame) || 0, sceneId: state.playMode.activeSceneId, label: `Object ${selectedPlayProp + 1} · Frame ${(Number(prop.frame) || 0) + 1} · ${id}` };
  }
  function selectPlayPropForNodeTrigger(index) {
    const next = Math.max(0, Math.min(Number(index) || 0, (state.playMode?.props?.length || 1) - 1));
    if (!state.playMode?.props?.[next]) return null;
    selectedPlayProp = next;
    syncSelectedPlayPropControls();
    renderPlayPropList();
    drawPlayScene();
    return selectedPlayPropTriggerOption();
  }
  function createCharacterInteractionNode() {
    saveCharacterEdits();
    const character = state.playMode?.dialogue?.characters?.[selectedDialogueCharacter];
    if (!character || character.role === "actor") { setStatus("Select an NPC before creating an interaction rule."); return false; }
    const option = interactionCharacterOptions().find(item => item.id === character.id);
    const created = window.PixelBugNodeEditor?.createInteractionForCharacter?.(option || character);
    if (!created) { setStatus("Open the Node Editor to create a character interaction rule."); return false; }
    renderDialogueCharacters();
    window.PixelBugNodeEditor?.openOverlay?.();
    return true;
  }
  function createNodeTriggerForSelectedProp() {
    normalizeProject();
    const option = selectedPlayPropTriggerOption();
    if (!option) { setStatus("Select or place a Play Mode object before creating a touch rule."); return; }
    selectedPlayProp = option.index;
    syncSelectedPlayPropControls();
    if (playPropTriggerInput) playPropTriggerInput.value = option.id;
    const created = window.PixelBugNodeEditor?.createTriggerForObject?.(option);
    renderPlayPropList();
    drawPlayScene();
    saveLocal();
    if (!created) setStatus(`Touch rule ${option.id} is ready for object ${option.index + 1}.`);
  }
  function applySelectedPlayPropFrame() {
    const value = Math.max(0, Math.min(Number(playPropFrameSelect?.value) || 0, state.frames.length - 1));
    if (playPropFrameSelect) playPropFrameSelect.value = String(value);
    const prop = state.playMode.props[selectedPlayProp];
    if (!prop) return false;
    pushHistory();
    prop.frame = value;
    renderPlayPropList();
    drawPlayScene();
    saveLocal();
    setStatus("Selected object frame updated.");
    return true;
  }
  function gameplayPieceSettings() {
    return { kind:playGameplayKindSelect?.value, item:playGameplayItemInput?.value || "key",
      score:playGameplayScoreInput?.value, damage:playGameplayDamageInput?.value,
      patrolRange:playGameplayPatrolRangeInput?.value, patrolSpeed:playGameplayPatrolSpeedInput?.value,
      bobHeight:playGameplayBobInput?.value, behavior:playGameplayBehaviorInput?.value,
      aggroRange:playGameplayAggroInput?.value, avoidObstacles:playGameplayAvoidInput?.checked !== false,
      platformJump:playGameplayJumpInput?.checked === true,
      altFrame:playGameplayAltFrameInput?.value === "" ? "" : Math.min(Number(playGameplayAltFrameInput?.value) || 0, state.frames.length - 1) };
  }
  function addGameplayComponent() {
    if (playRunning) return setStatus("Stop Play Mode before adding a gameplay piece.");
    const settings = gameplayPieceSettings();
    const options = {
      ...settings, selectedCell:voxelWorldSelectedCell,
      frame:Math.max(0, Math.min(Number(playPropFrameSelect?.value) || 0, state.frames.length - 1)),
      scale:Math.max(1, Math.min(Number(playPropScaleInput?.value) || playScale(), 16)),
      x:snapPlayCoordinate(Number(playPropXInput?.value) || 0),
      y:snapPlayCoordinate(Number(playPropYInput?.value) || 0)
    };
    const preview = window.PixelBugPlayComponentEditor.place(state.playMode, { ...options, dryRun:true }, window.PixelBugPlayGameplayComponents);
    if (!preview.ok) return setStatus(preview.message);
    pushHistory();
    const result = window.PixelBugPlayComponentEditor.place(state.playMode, options, window.PixelBugPlayGameplayComponents);
    if (!result.voxel) selectedPlayProp = result.selectedIndex;
    normalizeProject(); renderPlayPanel(); window.PixelBugNodeEditor?.render?.();
    drawPlayScene(); saveLocal(); setStatus(result.message);
  }
  function loadSelectedGameplayPiece() {
    const info = window.PixelBugPlayComponentEditor.inspect(state.playMode, state.playMode.props[selectedPlayProp]);
    if (!info) return setStatus("Select a 2D gameplay piece in the Objects list first.");
    const values = [[playGameplayKindSelect,info.kind],[playGameplayItemInput,info.item],
      [playGameplayScoreInput,info.score],[playGameplayDamageInput,info.damage],
      [playGameplayPatrolRangeInput,info.patrolRange],[playGameplayPatrolSpeedInput,info.patrolSpeed],
      [playGameplayBobInput,info.bobHeight],[playGameplayBehaviorInput,info.behavior],
      [playGameplayAggroInput,info.aggroRange],[playGameplayAltFrameInput,info.altFrame ?? ""]];
    values.forEach(([element,value]) => { if (element) element.value = String(value); });
    if (playGameplayAvoidInput) playGameplayAvoidInput.checked = info.avoidObstacles;
    if (playGameplayJumpInput) playGameplayJumpInput.checked = info.platformJump;
    if (playGameplayInspectorStatus) playGameplayInspectorStatus.textContent = `${info.kind} · ${state.playMode.props[selectedPlayProp].nodeTriggerId} · editable component + rule values`;
    setStatus("Loaded the selected component into the visual inspector.");
  }
  function updateSelectedGameplayPiece() {
    if (playRunning) return setStatus("Stop Play Mode before editing gameplay pieces.");
    const prop = state.playMode.props[selectedPlayProp];
    if (!prop?.componentKind) return setStatus("Select an existing 2D gameplay piece before applying properties.");
    const settings = gameplayPieceSettings();
    if (settings.kind !== prop.componentKind) return setStatus("Select the matching piece type before updating its properties.");
    pushHistory();
    const result = window.PixelBugPlayComponentEditor.update(state.playMode, prop, settings, window.PixelBugPlayGameplayComponents);
    if (!result.ok) return setStatus(result.message);
    normalizeProject(); renderPlayPropList(); window.PixelBugNodeEditor?.render?.();
    drawPlayScene(); saveLocal(); setStatus(result.message);
  }
  function addPlayProp() {
    pushHistory();
    const prefab = state.playMode.prefabs.find(item => item.id === playPropPrefabSelect?.value);
    const next = prefab ? clone(prefab.prop) : {};
    const requestedTrigger = normalizeNodeTriggerName(playPropTriggerInput?.value, `prop-${state.playMode.props.length + 1}`);
    const usedTriggers = new Set(state.playMode.props.map((prop, index) => normalizeNodeTriggerName(prop.nodeTriggerId, `prop-${index + 1}`)));
    state.playMode.props.push({
      ...next,
      frame: Number(playPropFrameSelect.value) || Number(next.frame) || 0,
      voxelAssetId: playVoxelAssetSelect ? playVoxelAssetSelect.value : (next.voxelAssetId || ""),
      voxelYaw: window.PixelBugPlayVoxelAssets.quarterTurn(playVoxelYawSelect?.value ?? next.voxelYaw),
      voxelPoseId: playVoxelPoseSelect?.value || "",
      x: snapPlayCoordinate(playPropXInput.value),
      y: snapPlayCoordinate(playPropYInput.value),
      scale: Math.max(1, Math.min(Number(playPropScaleInput?.value) || Number(next.scale) || playScale(), 16)),
      solid: playPropSolidInput ? playPropSolidInput.checked : next.solid !== false,
      voxelInFront: playPropDepthSelect?.value === "front",
      dialogueCharacterId: playPropDialogueSelect ? playPropDialogueSelect.value : next.dialogueCharacterId || "",
      openVariable: String(playPropOpenVariableInput?.value || next.openVariable || "").trim().slice(0, 32),
      nodeTriggerId: usedTriggers.has(requestedTrigger) ? uniquePlayPropTrigger(requestedTrigger) : requestedTrigger,
      targetSceneId: playPropTargetSceneSelect?.value || next.targetSceneId || "",
      targetX: playPropTargetXInput?.value.trim() ? Math.max(0, Math.min(Number(playPropTargetXInput.value) || 0, 20000)) : next.targetX ?? null,
      targetY: playPropTargetYInput?.value.trim() ? Math.max(0, Math.min(Number(playPropTargetYInput.value) || 0, 2160)) : next.targetY ?? null,
      prefabId: prefab?.id || ""
    });
    selectedPlayProp = state.playMode.props.length - 1;
    normalizeProject();
    renderPlayPanel();
    window.PixelBugNodeEditor?.render?.();
    drawPlayScene();
    saveLocal();
    setStatus("Frame object placed in Play Mode.");
  }
  function renderPlayPropList() {
    if (!playPropList) return;
    playPropList.innerHTML = "";
    state.playMode.props.forEach((prop, index) => {
      const row = document.createElement("div");
      row.className = "frame-row" + (index === selectedPlayProp ? " active" : "");
      row.setAttribute("role", "group");
      const voxel = window.PixelBugPlayVoxelAssets.findAsset(state.playMode.voxelAssets, prop);
      const objectLabel = voxel ? `Voxel ${voxel.name}${voxel.poses?.find(pose => pose.id === prop.voxelPoseId) ? ` · ${voxel.poses.find(pose => pose.id === prop.voxelPoseId).name}` : ""} · ${Number(prop.voxelYaw || 0) * 90}°` : `Frame ${prop.frame + 1}`;
      const assignedCharacter = prop.dialogueCharacterId ? dialogueCharacterById(prop.dialogueCharacterId) : null;
      const assignedName = prop.dialogueCharacterId && assignedCharacter ? ` · talks to ${assignedCharacter.name}` : "";
      const openName = prop.openVariable ? ` · opens with ${prop.openVariable}` : "";
      const pieceName = prop.componentKind ? ` · ${window.PixelBugPlayGameplayComponents.LABELS[prop.componentKind] || prop.componentKind}` : "";
      const targetScene = state.playMode.scenes.find(scene => scene.id === prop.targetSceneId);
      const transitionName = targetScene ? ` · to ${targetScene.name}` : "";
      const triggerName = normalizeNodeTriggerName(prop.nodeTriggerId, `prop-${index + 1}`);
      prop.nodeTriggerId = triggerName;
      const boundCount = nodeTriggerCount(triggerName);
      if (boundCount) row.classList.add("node-bound");
      const safeAssignedName = escapeHtml(assignedName);
      const safeTriggerName = escapeHtml(triggerName);
      const nodeText = boundCount ? `${boundCount} Rule${boundCount === 1 ? "" : "s"}` : "Make Rule";
      row.setAttribute("aria-label", `Object ${index + 1}, ${objectLabel}, x ${Math.round(prop.x)}, y ${Math.round(prop.y)}, scale ${prop.scale || playScale()}, ${prop.solid === false ? "ghost" : "solid"}, object name ${triggerName}, ${boundCount} bound rule${boundCount === 1 ? "" : "s"}${assignedName}${openName}${transitionName}`);
      row.innerHTML = `<button class="frame-chip" type="button" aria-label="Select object ${index + 1}">${index + 1}</button><span>${escapeHtml(objectLabel)}</span><small>x${Math.round(prop.x)} y${Math.round(prop.y)} · ${prop.scale}× · ${prop.solid === false ? "Ghost" : "Solid"}${safeAssignedName}${escapeHtml(pieceName)}${escapeHtml(openName)}${escapeHtml(transitionName)} · name ${safeTriggerName}</small><button class="node-bind-chip" type="button" aria-label="Create or open touch rule for object ${index + 1}">${nodeText}</button><button class="collision-chip" type="button" aria-pressed="${prop.solid !== false}" aria-label="Toggle collision for object ${index + 1}">${prop.solid === false ? "Collision Off" : "Collision On"}</button><span class="sr-only">Object ${index + 1} uses ${escapeHtml(objectLabel)}, x position ${Math.round(prop.x)}, y position ${Math.round(prop.y)}, scale ${prop.scale || playScale()}, collision ${prop.solid === false ? "off" : "on"}, object name ${safeTriggerName}, bound rule count ${boundCount}${safeAssignedName}${escapeHtml(openName)}.</span>`;
      row.onclick = event => {
        selectedPlayProp = index;
        if (event.target.classList.contains("collision-chip")) { toggleSelectedPlayPropCollision(); return; }
        if (event.target.classList.contains("node-bind-chip")) { syncSelectedPlayPropControls(); createNodeTriggerForSelectedProp(); return; }
        syncSelectedPlayPropControls();
        renderPlayPropList();
        window.PixelBugNodeEditor?.render?.();
        drawPlayScene();
      };
      playPropList.appendChild(row);
    });
  }
  function toggleSelectedPlayPropCollision() {
    const prop = state.playMode.props[selectedPlayProp];
    if (!prop) return;
    pushHistory();
    prop.solid = prop.solid === false;
    syncSelectedPlayPropControls();
    renderPlayPropList();
    drawPlayScene();
    saveLocal();
    setStatus(prop.solid === false ? "Selected object collision disabled." : "Selected object collision enabled.");
  }
  function deleteSelectedPlayProp() {
    if (selectedPlayProp < 0 || selectedPlayProp >= state.playMode.props.length) return;
    pushHistory();
    state.playMode.props.splice(selectedPlayProp, 1);
    selectedPlayProp = Math.min(selectedPlayProp, state.playMode.props.length - 1);
    renderPlayPanel();
    drawPlayScene();
    saveLocal();
    setStatus("Selected Play Mode object deleted.");
  }
  function uniquePlayPropTrigger(base = "prop") {
    const used = new Set(state.playMode.props.map((prop, index) => normalizeNodeTriggerName(prop.nodeTriggerId, `prop-${index + 1}`)));
    const root = normalizeNodeTriggerName(base, "prop").replace(/-copy(?:-\d+)?$/i, "") || "prop";
    let candidate = `${root}-copy`.slice(0, 32);
    let suffix = 2;
    while (used.has(candidate)) candidate = `${root.slice(0, Math.max(1, 27 - String(suffix).length))}-copy-${suffix++}`.slice(0, 32);
    return candidate;
  }
  function duplicateSelectedPlayProp() {
    const source = state.playMode.props[selectedPlayProp];
    if (!source) return;
    pushHistory();
    const copy = clone(source);
    copy.nodeTriggerId = uniquePlayPropTrigger(source.nodeTriggerId || `prop-${selectedPlayProp + 1}`);
    const snap = playObjectSnap();
    const metrics = playPropRect(copy);
    copy.x = Math.max(0, Math.min(playWorldWidth() - metrics.w, snapPlayCoordinate((Number(source.x) || 0) + snap)));
    copy.y = Math.max(0, Math.min(playCanvas.height - metrics.h, snapPlayCoordinate((Number(source.y) || 0) + snap)));
    state.playMode.props.splice(selectedPlayProp + 1, 0, copy);
    selectedPlayProp += 1;
    renderPlayPanel();
    drawPlayScene();
    saveLocal();
    setStatus("Selected Play Mode object duplicated.");
  }
  function moveSelectedPlayPropOrder(delta) {
    if (selectedPlayProp < 0 || selectedPlayProp >= state.playMode.props.length) return;
    const target = Math.max(0, Math.min(state.playMode.props.length - 1, selectedPlayProp + delta));
    if (target === selectedPlayProp) return;
    pushHistory();
    const [prop] = state.playMode.props.splice(selectedPlayProp, 1);
    state.playMode.props.splice(target, 0, prop);
    selectedPlayProp = target;
    renderPlayPanel();
    drawPlayScene();
    saveLocal();
    setStatus(delta > 0 ? "Selected object moved forward." : "Selected object moved backward.");
  }
  function nudgeSelectedPlayProp(dx, dy) {
    const prop = state.playMode.props[selectedPlayProp];
    if (!prop) return false;
    pushHistory();
    const rect = playPropRect(prop);
    prop.x = Math.max(0, Math.min(playWorldWidth() - rect.w, snapPlayCoordinate((Number(prop.x) || 0) + dx)));
    prop.y = Math.max(0, Math.min(playCanvas.height - rect.h, snapPlayCoordinate((Number(prop.y) || 0) + dy)));
    syncSelectedPlayPropControls();
    renderPlayPropList();
    drawPlayScene();
    saveLocal();
    return true;
  }
  function wirePlayEditHistory(input) {
    if (!input) return;
    let active = false;
    const begin = () => { if (playRunning || active) return; pushHistory(); active = true; };
    const end = () => { if (!active) return; finalizePendingHistory(); active = false; };
    input.addEventListener("pointerdown", begin, true);
    input.addEventListener("focus", begin);
    input.addEventListener("change", end);
    input.addEventListener("blur", end);
  }
  function updatePlaySceneSettings() {
    pushHistory();
    state.playMode.sceneWidth = Number(playSceneWidthInput?.value) || 640;
    state.playMode.sceneHeight = Number(playSceneHeightInput?.value) || 360;
    state.playMode.worldWidth = Number(playWorldWidthInput?.value) || Math.max(1600, state.playMode.sceneWidth);
    state.playMode.groundY = Number(playGroundYInput?.value) || Math.round(state.playMode.sceneHeight * 0.84);
    state.playMode.actorScale = Math.max(0.5, Math.min(Number(playActorScaleInput?.value) || playScale(), 32));
    normalizeProject();
    resetPlayActor(false);
    renderPlayPanel();
    saveLocal();
  }
  function setPlayModeScreen(enabled) {
    if (enabled) modeWorkflowController.leave(["mod", "voxel"]);
    playModeScreen = enabled;
    if (enabled) modeWorkflowController.leave(["print"]);
    syncPlayVoxelTurntable();
    document.body.classList.toggle("play-mode", enabled);
    syncTouchLayout();
    syncRearrangeAvailability();
    if (playPanel) playPanel.hidden = !enabled;
    playModeBtn.setAttribute("aria-pressed", String(enabled));
    playModeBtn.textContent = enabled ? "Base Mode" : "Play Mode";
    if (enabled) {
      playDialogueActive = false;
      activeDialogueSourceId = "";
      if (state.playMode?.dialogue) state.playMode.dialogue.enabled = false;
      renderPlayPanel();
      resetPlayActor(false);
      setStatus("Play Mode ready.");
    } else {
      setPlayRunning(false);
      setStatus("Base Mode ready.");
    }
  }

  return {
    normalizeNodeTriggerName, nodeTriggerCount, characterInteractionNodeCount, selectedPlayPropTriggerOption,
    selectPlayPropForNodeTrigger, createCharacterInteractionNode, createNodeTriggerForSelectedProp,
    applySelectedPlayPropFrame, addGameplayComponent, loadSelectedGameplayPiece, updateSelectedGameplayPiece,
    addPlayProp, renderPlayPropList, toggleSelectedPlayPropCollision, deleteSelectedPlayProp,
    duplicateSelectedPlayProp, moveSelectedPlayPropOrder, nudgeSelectedPlayProp, wirePlayEditHistory,
    updatePlaySceneSettings, setPlayModeScreen
  };
})();
