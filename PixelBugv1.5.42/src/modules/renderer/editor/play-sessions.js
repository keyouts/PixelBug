const {
  setPlayRunning
} = (() => {
  function setPlayRunning(next) {
    if (!playCanvas) return;
    const wasRunning = playRunning;
    if (next && !wasRunning) {playAccessAnnouncer?.reset();beginPlayRuntime();resetPlayActor(false);}
    playRunning = Boolean(next);
    syncPlayVoxelTurntable();
    playRunBtn.textContent = playRunning ? "Stop" : "Run";
    playRunBtn.setAttribute("aria-pressed", String(playRunning));
    playKeys = {};
    if (playRunning) {
      playPaused = false;
      playGameFinished = false;
      if (state.playMode.worldType === "voxel3d") voxelWorldActor = window.PixelBugPlayVoxelWorld.initialActor(state.playMode.voxelWorld);
      voxelWorldTriggerEntered.clear();
      playLastFrameTime = 0;
    window.PixelBugPlayRuntimeCore.resetSimulationClock(playSimulationClock);
    playJumpHeld = false; window.PixelBugPlayRuntimeCore.resetJumpAssist(playJumpAssist);
      playTransitionCooldownUntil = 0;
      playSceneTransitionTimes = [];
      syncPlayAudio(true);
      playDialogueCompleteCallback = null;
      playDialogueActive = false;
      activeDialogueSourceId = "";
      playNodeMessageText = "";
      hidePlayNodeMessageBox();
      resetDialogueTypewriter();
      window.PixelBugNodeEditor?.resetRuntime?.();
      setPlayAuthoringLocked(true);
      window.PixelBugNodeEditor?.runEvent?.("sceneStart", { sceneId: state.playMode.activeSceneId, sceneName: state.playMode.scenes?.find(scene => scene.id === state.playMode.activeSceneId)?.name || "Scene" });
      cancelAnimationFrame(playFrameRequest);
      updatePlayRuntimeInspector(true);
      playFrameRequest = requestAnimationFrame(stepPlay);
      playEditorSession.mount();
      playCanvas.focus({preventScroll:true});
    } else {
      playEditorSession.stop();
      playAccessAnnouncer?.reset();
      stopPlayAudio();
      playDialogueCompleteCallback = null;
      playDialogueActive = false;
      activeDialogueSourceId = "";
      playPaused = false;
      playGameFinished = false;
      playLastFrameTime = 0;
    window.PixelBugPlayRuntimeCore.resetSimulationClock(playSimulationClock);
    playJumpHeld = false; window.PixelBugPlayRuntimeCore.resetJumpAssist(playJumpAssist);
      playTransitionCooldownUntil = 0;
      playSceneTransitionTimes = [];
      cancelAnimationFrame(playFrameRequest);
      playActor.vx = 0;
      playActor.vy = 0;
      hidePlayNodeMessageBox();
      setPlayAuthoringLocked(false);
      if (wasRunning) restorePlayAuthoringMode();
      drawPlayScene();
      window.PixelBugNodeEditor?.render?.();
      updatePlayRuntimeInspector(true);
    }
    setPlayPaused(false);
    window.PixelBugPlayGuide?.render?.();
  }

  return {
    setPlayRunning
  };
})();
