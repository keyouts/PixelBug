const {
  showPlayNodeMessage, startPlayDialogueAtLine, setPlayNodeCheckpoint, movePlayActorBy, finishPlayNodeGraph,
  setPlayAuthoringLocked, setPlayPaused, updatePlayRuntimeInspector, playRuntimeSnapshot, playNodeCheckpoint,
  resetPlayActor, centerPlayActor, stepPlay
} = (() => {
  // Module state
  let playRuntimeInspectorLast = 0;

  function showPlayNodeMessage(message, duration = 3600) {
    playNodeMessageText = String(message || "").slice(0, 180);
    playNodeMessageUntil = performance.now() + Math.max(900, Math.min(Number(duration) || 3600, 10000));
    if (playNodeMessageText) setStatus(playNodeMessageText);
    syncPlayNodeMessageBox();
    drawPlayScene();
  }
  function startPlayDialogueAtLine(lineIndex = 0, onComplete = null) {
    normalizeProject();
    playDialogueCompleteCallback = typeof onComplete === "function" ? onComplete : null;
    playDialogueActive = true;
    activeDialogueSourceId = "node-editor";
    state.playMode.dialogue.enabled = true;
    state.playMode.dialogue.currentLine = Math.max(0, Math.min(Number(lineIndex) || 0, state.playMode.dialogue.lines.length - 1));
    resetDialogueTypewriter();
    renderDialogueControls();
    drawPlayScene();
    setStatus("Rule dialogue started.");
    return true;
  }
  function setPlayNodeCheckpoint() {
    normalizeProject();
    if (!state.playMode.nodeEditor || typeof state.playMode.nodeEditor !== "object") state.playMode.nodeEditor = {};
    if (!state.playMode.nodeEditor.runtime || typeof state.playMode.nodeEditor.runtime !== "object") state.playMode.nodeEditor.runtime = {};
    const cp=state.playMode.worldType==="voxel3d"&&voxelWorldActor?
      {sceneId:state.playMode.activeSceneId,x:voxelWorldActor.x,y:voxelWorldActor.y,z:voxelWorldActor.z}:
      {sceneId:state.playMode.activeSceneId,x:playActor.x,y:playActor.y};
    state.playMode.checkpoint=cp;
    state.playMode.nodeEditor.runtime.checkpoint={...cp};
    saveLocal();
    setStatus("Checkpoint saved.");
  }
  function movePlayActorBy(dx = 0, dy = 0) {
    if(state.playMode.worldType==="voxel3d"&&voxelWorldActor){
      const world=state.playMode.voxelWorld;
      // Voxel coordinates
      voxelWorldActor.x=Math.max(.3,Math.min(world.width-.3,voxelWorldActor.x+(Number(dx)||0)));
      voxelWorldActor.z=Math.max(.3,Math.min(world.depth-.3,voxelWorldActor.z+(Number(dy)||0)));
      voxelWorldActor.vy=0;drawPlayScene();return;
    }
    const actorMetrics = playActorMetrics();
    const ground = Math.max(32, Math.min(Number(state.playMode.groundY) || playCanvas.height - 48, playCanvas.height - 8));
    playActor.x = Math.max(0, Math.min(playWorldWidth() - actorMetrics.w, playActor.x + (Number(dx) || 0)));
    playActor.y = Math.max(0, Math.min(ground - actorMetrics.h, playActor.y + (Number(dy) || 0)));
    playActor.vx = 0;
    playActor.vy = 0;
    drawPlayScene();
  }
  function finishPlayNodeGraph(message = "Finished.") {
    playGameFinished = true;
    playActor.vx = 0;
    playActor.vy = 0;
    showPlayNodeMessage(message, 3600);
    updatePlayRuntimeInspector(true);
  }
  function setPlayAuthoringLocked(locked) {
    const selectors = [".play-section-grid button", ".play-section-grid input", ".play-section-grid select", ".play-section-grid textarea", "#play-workspace-controls button", "#play-workspace-controls input", "#play-workspace-controls select", "#play-workspace-controls textarea", "#play-world-controls button", "#play-world-controls input", "#play-world-controls select", "#node-editor-overlay button", "#node-editor-overlay input", "#node-editor-overlay select", "#node-editor-overlay textarea"];
    document.querySelectorAll(selectors.join(",")).forEach(element => {
      if (!(element instanceof HTMLButtonElement || element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement)) return;
      if (locked) {
        if (!element.hasAttribute("data-play-lock-disabled")) element.setAttribute("data-play-lock-disabled", element.disabled ? "1" : "0");
        element.disabled = true;
      } else if (element.hasAttribute("data-play-lock-disabled")) {
        element.disabled = element.getAttribute("data-play-lock-disabled") === "1";
        element.removeAttribute("data-play-lock-disabled");
      }
    });
    document.body.classList.toggle("play-authoring-locked", locked);
  }
  function setPlayPaused(next) {
    playPaused = Boolean(next) && playRunning && !playGameFinished;
    playLastFrameTime = 0;
    window.PixelBugPlayRuntimeCore.resetSimulationClock(playSimulationClock);
    playJumpHeld = false; window.PixelBugPlayRuntimeCore.resetJumpAssist(playJumpAssist);
    playKeys = {};
    if (playPauseBtn) {
      playPauseBtn.disabled = !playRunning || playGameFinished;
      playPauseBtn.textContent = playPaused ? "Resume" : "Pause";
      playPauseBtn.setAttribute("aria-pressed", String(playPaused));
    }
    if (playStepBtn) playStepBtn.disabled = !playRunning || !playPaused || playGameFinished;
    updatePlayRuntimeInspector(true);
  }
  function updatePlayRuntimeInspector(force = false) {
    const now = performance.now();
    if (!force && now - playRuntimeInspectorLast < 100) return;
    playRuntimeInspectorLast = now;
    const scene = state.playMode?.scenes?.find(item => item.id === state.playMode.activeSceneId);
    const runtime = state.playMode?.nodeEditor?.runtime || {};
    const nodeState = window.PixelBugNodeEditor?.getRuntimeState?.() || {};
    const checkpoint = playNodeCheckpoint();
    const variables = Object.entries(runtime.variables || state.playMode?.variables || {}).slice(0, 6);
    const inventory = Array.isArray(runtime.inventory) ? runtime.inventory : state.playMode?.inventory || [];
    if(playRunning&&accessibilityPreferences.announceActions){
      playAccessAnnouncer ||= window.PixelBugPlaySessionState.createAnnouncer(document,"play-access-");
      const dialogue=state.playMode.dialogue;
      const line=playDialogueActive?dialogue?.lines?.[dialogue.currentLine]:null;
      const speaker=line?.speaker||dialogue?.characters?.find(character=>character.id===line?.characterId)?.name||"Character";
      playAccessAnnouncer.observe({scene:`${scene?.name||state.playMode.activeSceneId}. ${isPlayVoxelWorld()?"Voxel 3D world.":"2D world."} ${playInputPreferences.helpText(playPreferences,isPlayVoxelWorld())}`,dialogue:line?`${speaker}: ${line.text||""}`:"",inventory});
    }
    if (playRuntimeStateOutput) playRuntimeStateOutput.textContent = playGameFinished ? "Finished" : playRunning ? playPaused ? "Paused" : "Running" : "Stopped";
    if (playRuntimeSceneOutput) playRuntimeSceneOutput.textContent = scene?.name || state.playMode?.activeSceneId || "—";
    if (playRuntimeActorOutput) playRuntimeActorOutput.textContent = state.playMode.worldType === "voxel3d" && voxelWorldActor
      ? `X ${voxelWorldActor.x.toFixed(1)} · Y ${voxelWorldActor.y.toFixed(1)} · Z ${voxelWorldActor.z.toFixed(1)}`
      : `${Math.round(playActor.x)}, ${Math.round(playActor.y)}`;
    if (playRuntimeCheckpointOutput) playRuntimeCheckpointOutput.textContent = checkpoint ? `${checkpoint.sceneId || "scene"} · ${Math.round(checkpoint.x)}, ${Math.round(checkpoint.y)}` : "None";
    if (playRuntimeRuleOutput) playRuntimeRuleOutput.textContent = nodeState.currentLabel || nodeState.lastTrigger || "None";
    if (playRuntimeValuesOutput) playRuntimeValuesOutput.textContent = variables.length ? variables.map(([key, value]) => `${key}=${value}`).join(" · ") : "None";
    if (playRuntimeInventoryOutput) playRuntimeInventoryOutput.textContent = inventory.length ? inventory.slice(0, 8).join(" · ") : "Empty";
    if (playPauseBtn) {
      playPauseBtn.disabled = !playRunning || playGameFinished;
      playPauseBtn.textContent = playPaused ? "Resume" : "Pause";
      playPauseBtn.setAttribute("aria-pressed", String(playPaused));
    }
    if (playStepBtn) playStepBtn.disabled = !playRunning || !playPaused || playGameFinished;
    if (playUndoBtn) playUndoBtn.disabled = playRunning;
    if (playRedoBtn) playRedoBtn.disabled = playRunning;
    if (playValidateBtn) playValidateBtn.disabled = playRunning;
  }
  function playRuntimeSnapshot() {
    return {
      running: playRunning,
      paused: playPaused,
      finished: playGameFinished,
      actor: playActorRect(),
      tick: playTick,
      sceneId: state.playMode.activeSceneId,
      props: state.playMode.props.map((prop, index) => ({ index, prop, rect: playPropRect(prop) })).filter(entry => !playComponentCollected(entry.prop))
    };
  }
  function playNodeCheckpoint() {
    const checkpoint = state.playMode?.checkpoint || state.playMode?.nodeEditor?.runtime?.checkpoint;
    if (!checkpoint || !Number.isFinite(Number(checkpoint.x)) || !Number.isFinite(Number(checkpoint.y))) return null;
    return { sceneId: checkpoint.sceneId || state.playMode.activeSceneId, x: Number(checkpoint.x), y: Number(checkpoint.y), z: Number.isFinite(Number(checkpoint.z)) ? Number(checkpoint.z) : undefined };
  }
  function resetPlayActor(useCheckpoint = true) {
    syncPlayCanvasSize();
    if (state.playMode.worldType === "voxel3d") {
      voxelWorldActor = window.PixelBugPlayVoxelWorld.initialActor(state.playMode.voxelWorld);
      voxelWorldTriggerEntered.clear();
      const cp=useCheckpoint?playNodeCheckpoint():null;
      if(cp?.sceneId===state.playMode.activeSceneId){
        const world=state.playMode.voxelWorld;
        voxelWorldActor.x=Math.max(.3,Math.min(world.width-.3,cp.x));
        voxelWorldActor.y=Math.max(0,Math.min(world.height,cp.y));
        voxelWorldActor.z=Math.max(.3,Math.min(world.depth-.3,Number(cp.z??world.start.z)));
      }
      playDialogueActive = false;
      playDialogueCompleteCallback = null;
      activeDialogueSourceId = "";
      playActor.vx = playActor.vy = 0;
      playTick = 0;
      playGameFinished = false;
      playLastFrameTime = 0;
    window.PixelBugPlayRuntimeCore.resetSimulationClock(playSimulationClock);
    playJumpHeld = false; window.PixelBugPlayRuntimeCore.resetJumpAssist(playJumpAssist);
      updatePlayRuntimeInspector(true);
      drawPlayScene();
      return;
    }
    playDialogueCompleteCallback = null;
    playDialogueActive = false;
    activeDialogueSourceId = "";
    let checkpoint = useCheckpoint ? playNodeCheckpoint() : null;
    if (checkpoint?.sceneId && checkpoint.sceneId !== state.playMode.activeSceneId) {
      const checkpointScene = state.playMode.scenes.find(scene => scene.id === checkpoint.sceneId);
      if (checkpointScene) {
        captureActivePlayScene();
        applyPlayScene(checkpointScene);
        normalizeProject();
        selectedPlayProp = -1;
        renderPlayPanel();
        if (playRunning) {
          playTransitionCooldownUntil = performance.now() + 400;
          syncPlayAudio(true);
        }
      } else checkpoint = null;
    }
    const ground = Math.max(32, Math.min(Number(state.playMode.groundY) || playCanvas.height - 48, playCanvas.height - 8));
    const actorMetrics = playActorMetrics();
    playActor = {
      x: Math.max(0, Math.min(playWorldWidth() - actorMetrics.w, checkpoint ? checkpoint.x : 24)),
      y: Math.max(0, Math.min(ground - actorMetrics.h, checkpoint ? checkpoint.y : ground - actorMetrics.h)),
      vx: 0,
      vy: 0,
      grounded: true,
      facing: 1
    };
    playCameraX = checkpoint ? Math.max(0, Math.min(playWorldWidth() - playCanvas.width, playActor.x - Math.round(playCanvas.width * 0.3))) : 0;
    playTick = 0;
    playGameFinished = false;
    playLastFrameTime = 0;
    window.PixelBugPlayRuntimeCore.resetSimulationClock(playSimulationClock);
    playJumpHeld = false; window.PixelBugPlayRuntimeCore.resetJumpAssist(playJumpAssist);
    updatePlayRuntimeInspector(true);
    drawPlayScene();
    if (playRunning) setPlayAuthoringLocked(true);
  }
  function centerPlayActor() {
    if (state.playMode.worldType === "voxel3d") { voxelWorldActor = window.PixelBugPlayVoxelWorld.initialActor(state.playMode.voxelWorld); drawPlayScene(); return; }
    syncPlayCanvasSize();
    const ground = Math.max(32, Math.min(Number(state.playMode.groundY) || playCanvas.height - 48, playCanvas.height - 8));
    const actorMetrics = playActorMetrics();
    playActor.x = Math.round(playCameraX + (playCanvas.width - actorMetrics.w) / 2);
    playActor.y = ground - actorMetrics.h;
    playActor.vx = 0;
    playActor.vy = 0;
    playActor.grounded = true;
    drawPlayScene();
  }
  function syncVoxelWorldRuleMarkers() {
    if(!playRunning||!voxelWorldActor||playGameFinished)return;
    const world=state.playMode.voxelWorld;
    const entered=new Set();
    for(const marker of world.markers||[]) {
      if(marker.kind!=="trigger")continue;
      const location=window.PixelBugPlayVoxelWorld.markerPosition(world,marker,playTick,voxelWorldActor);
      const distance=Math.hypot(voxelWorldActor.x-location.x,voxelWorldActor.z-location.z);
      if(distance>=.9||Math.abs(voxelWorldActor.y-location.y)>=1.6)continue;
      entered.add(marker.id);
      if(!voxelWorldTriggerEntered.has(marker.id))window.PixelBugNodeEditor?.runEvent?.("triggerEnter",{sceneId:state.playMode.activeSceneId,id:marker.triggerId||marker.id,name:marker.triggerId||marker.id,ids:[marker.id,marker.triggerId||marker.id]});
    }
    voxelWorldTriggerEntered=entered;
  }
  function stepPlay(now = performance.now(), forceStep = false) {
    if (!playRunning) return;
    const options = { now, simulate: simulatePlayTick, draw: drawPlayScene, inspect: updatePlayRuntimeInspector };
    if (forceStep) return window.PixelBugPlayFrameController.singleStep(options);
    return window.PixelBugPlayFrameController.advance({
      ...options, clock: playSimulationClock, core: window.PixelBugPlayRuntimeCore, paused: playPaused,
      schedule: () => { playFrameRequest = requestAnimationFrame(stepPlay); }
    });
  }
  function simulatePlayTick(now = performance.now()) {
    syncPlayCanvasSize();
    const seconds = window.PixelBugPlayRuntimeCore.FIXED_STEP_SECONDS;
    playLastFrameTime = now;
    if (state.playMode.worldType === "voxel3d") {
      const gamepad = window.PixelBugPlayInputController.readGamepad(navigator.getGamepads?.());
      if (!voxelWorldActor) voxelWorldActor = window.PixelBugPlayVoxelWorld.initialActor(state.playMode.voxelWorld);
      if (!playGameFinished) {
        if(state.playMode.voxelWorld?.turntable===true&&!playPreferences.reduceMotion)window.PixelBugPlayVoxelWorld.orbit(state.playMode.voxelWorld,seconds*.5);
        const input = playInputPreferences.directions(playKeys,gamepad,playDialogueActive,playPreferences);
        window.PixelBugPlayVoxelWorld.step(state.playMode.voxelWorld, voxelWorldActor, input, seconds);
        syncVoxelWorldRuleMarkers();
        if(gamepad.interact&&!playGamepadInteractPressed)playDialogueActive?advanceDialogueRuntime():runCharacterInteraction();
        playGamepadInteractPressed=gamepad.interact;
        playTick++;
        window.PixelBugNodeEditor?.drainRuleQueue?.(playTick);
        playEditorSession.frame();
      }
      return;
    }
    const actorMetrics = playActorMetrics();
    const actorH = actorMetrics.h;
    const actorW = actorMetrics.w;
    const ground = Math.max(32, Math.min(Number(state.playMode.groundY) || playCanvas.height - 48, playCanvas.height - 8));
    if (playGameFinished) {
      playActor.vx = 0;
      playActor.vy = 0;
      return;
    }
    const gamepad = window.PixelBugPlayInputController.readGamepad(navigator.getGamepads?.());
    const input = playInputPreferences.directions(playKeys,gamepad,false,playPreferences);
    const left = input.left;
    const right = input.right;
    const jump = input.jump || input.up;
    if (gamepad.interact && !playGamepadInteractPressed) playDialogueActive ? advanceDialogueRuntime() : runCharacterInteraction();
    playGamepadInteractPressed = gamepad.interact;
    const physics = playPhysics();
    playActor.vx = window.PixelBugPlayRuntimeCore.horizontalVelocity(playActor.vx,
      playDialogueActive ? 0 : (right && !left ? 1 : left && !right ? -1 : 0), physics.moveSpeed, seconds, state.playMode);
    if (playActor.vx) playActor.facing = playActor.vx > 0 ? 1 : -1;
    const justJumped = window.PixelBugPlayRuntimeCore.assistedJump(playJumpAssist, jump, playActor.grounded, playDialogueActive);
    playJumpHeld = Boolean(jump);
    if (justJumped && !playDialogueActive) { playActor.vy = -physics.jumpSpeed; playActor.grounded = false; }
    playActor.vy = window.PixelBugPlayRuntimeCore.advanceVelocity(
      window.PixelBugPlayRuntimeCore.releasedJumpVelocity(playActor.vy, jump, state.playMode), physics.gravity, seconds);
    playActor.grounded = false;
    playActor.x = Math.max(0, Math.min(playWorldWidth() - actorW, window.PixelBugPlayRuntimeCore.advanceAxis(playActor.x, playActor.vx, seconds)));
    let actorBox = playActorRect();
    const transition = now >= playTransitionCooldownUntil ? state.playMode.props.find(prop => prop.targetSceneId && rectsOverlap(actorBox, playPropRect(prop))) : null;
    if (transition && switchPlayScene(transition.targetSceneId, true,
      window.PixelBugPlayScenePortal.entry(transition, state.playMode.scenes.find(scene => scene.id === transition.targetSceneId)))) {
      playLastFrameTime = 0;
    window.PixelBugPlayRuntimeCore.resetSimulationClock(playSimulationClock);
    playJumpHeld = false; window.PixelBugPlayRuntimeCore.resetJumpAssist(playJumpAssist);
      return;
    }
    solidPlayProps().forEach(prop => {
      const r = playPropRect(prop);
      if (!rectsOverlap(actorBox, r)) return;
      if (playActor.vx > 0) playActor.x = r.x - actorW;
      if (playActor.vx < 0) playActor.x = r.x + r.w;
      playActor.vx = 0;
      actorBox = playActorRect();
    });
    playActor.y = window.PixelBugPlayRuntimeCore.advanceAxis(playActor.y, playActor.vy, seconds);
    actorBox = playActorRect();
    solidPlayProps().forEach(prop => {
      const r = playPropRect(prop);
      if (!rectsOverlap(actorBox, r)) return;
      if (playActor.vy > 0) { playActor.y = r.y - actorH; playActor.grounded = true; }
      if (playActor.vy < 0) playActor.y = r.y + r.h;
      playActor.vy = 0;
      actorBox = playActorRect();
    });
    if (playActor.y + actorH >= ground) { playActor.y = ground - actorH; playActor.vy = 0; playActor.grounded = true; }
    updatePlayCamera(seconds, true);
    playTick++;
    window.PixelBugNodeEditor?.drainRuleQueue?.(playTick);
    window.PixelBugNodeEditor?.syncPlayMode?.();
    playEditorSession.frame();

  }

  return {
    showPlayNodeMessage, startPlayDialogueAtLine, setPlayNodeCheckpoint, movePlayActorBy, finishPlayNodeGraph,
    setPlayAuthoringLocked, setPlayPaused, updatePlayRuntimeInspector, playRuntimeSnapshot, playNodeCheckpoint,
    resetPlayActor, centerPlayActor, stepPlay
  };
})();
