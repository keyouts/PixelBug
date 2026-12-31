const {
  clampPlayLayer, normalizePlayAudioRecord, normalizePlayAudioAsset, parsePlayUiModCode, stringifyPlayUiMod,
  projectWidth, projectHeight, projectLabel, syncProjectSizeAlias, playSceneSnapshot, captureActivePlayScene,
  applyPlayScene, stopPlayAudio, syncPlayAudio, renderPlaySceneManager, switchPlayScene, addPlayScene,
  deleteActivePlayScene, renameActivePlayScene, addInventoryItem, saveSelectedPlayPrefab, loadSceneAudio,
  playUiMod, moveActivePlayScene
} = (() => {
  // Play helpers
  function clampPlayLayer(layer, index = 0) { return PlayAuthoringState.clampPlayLayer(layer, index, state.frames.length); }
  function normalizePlayAudioRecord(audio = {}) { return PlayAuthoringState.normalizePlayAudioRecord(audio, window.PixelBugAudioStudio?.helpers); }
  function normalizePlayAudioAsset(asset = {}, index = 0) { return PlayAuthoringState.normalizePlayAudioAsset(asset, index, window.PixelBugAudioStudio?.helpers); }
  function parsePlayUiModCode(code) { return PlayAuthoringState.parsePlayUiModCode(code, (value, limits) => window.PixelBugProjectGuard.inspect(value, limits)); }
  function stringifyPlayUiMod(ui = state.playMode?.ui) { return PlayAuthoringState.stringifyPlayUiMod(ui); }
  // Project data
  function projectWidth(project = state) { return Math.max(1, Number(project.width) || Number(project.size) || 32); }
  function projectHeight(project = state) { return Math.max(1, Number(project.height) || Number(project.size) || 32); }
  function projectLabel(project = state) { return `${projectWidth(project)} × ${projectHeight(project)}`; }
  function syncProjectSizeAlias(project = state) { project.width = projectWidth(project); project.height = projectHeight(project); project.size = Math.max(project.width, project.height); }
  function playAudioAssetById(id) {
    return (state.playMode?.audioLibrary || []).find(asset => String(asset.id) === String(id)) || null;
  }
  function resolvedPlayAudio(audio = state.playMode?.audio) {
    const record = normalizePlayAudioRecord(audio || {});
    const asset = record.assetId ? playAudioAssetById(record.assetId) : null;
    return asset?.dataUrl ? { ...record, name: asset.name, dataUrl: asset.dataUrl, kind: asset.kind } : record;
  }
  function playAudioMixerVolume(kind = "music") {
    const mixer = state.playMode?.audioMixer || {};
    const master = Math.max(0, Math.min(Number(mixer.master) || 0, 1));
    if (kind === "music") return mixer.muteMusic === true ? 0 : master * Math.max(0, Math.min(Number(mixer.music) || 0, 1));
    return mixer.muteSfx === true ? 0 : master * Math.max(0, Math.min(Number(mixer.sfx) || 0, 1));
  }
  function playSceneModelDeps() {
    return { sceneId:playSceneId, clone, defaultVisualLayers:defaultPlayVisualLayers,
      defaultDialogue:defaultDialogueState, defaultUi:defaultPlayUiMod,
      normalizeAudio:normalizePlayAudioRecord,
      parseClip:window.PixelBugPlayRuntimeCore.parseClip,
      quarterTurn:window.PixelBugPlayVoxelAssets.quarterTurn,
      normalizeWorld:window.PixelBugPlayVoxelWorld.normalize };
  }
  function playSceneSnapshot(source = state?.playMode || {}, id = "scene-main", name = "Scene 1") {
    return window.PixelBugPlaySceneModel.snapshot(source, id, name, playSceneModelDeps());
  }
  function captureActivePlayScene() {
    const pm = state?.playMode;
    if (!pm || !Array.isArray(pm.scenes) || !pm.scenes.length) return;
    const index = pm.scenes.findIndex(scene => scene.id === pm.activeSceneId);
    if (index < 0) return;
    const current = pm.scenes[index];
    pm.scenes[index] = playSceneSnapshot(pm, current.id, current.name);
  }
  function applyPlayScene(scene) {
    window.PixelBugPlaySceneModel.apply(state.playMode, scene, playSceneModelDeps());
  }
  function stopPlayAudio() {
    if (!playAudioElement) return;
    playAudioElement.pause();
    playAudioElement.removeAttribute("src");
    playAudioElement.load();
    playAudioElement = null;
  }
  function syncPlayAudio(shouldPlay = playRunning) {
    const audio = resolvedPlayAudio();
    if (!shouldPlay || !audio?.dataUrl || playAudioMixerVolume("music") <= 0) { stopPlayAudio(); return; }
    if (!playAudioElement || playAudioElement.dataset.sceneId !== state.playMode.activeSceneId || playAudioElement.dataset.assetId !== String(audio.assetId || "") || playAudioElement.src !== audio.dataUrl) {
      stopPlayAudio();
      playAudioElement = new Audio(audio.dataUrl);
      playAudioElement.dataset.sceneId = state.playMode.activeSceneId;
      playAudioElement.dataset.assetId = String(audio.assetId || "");
    }
    playAudioElement.loop = audio.loop !== false;
    playAudioElement.volume = Math.max(0, Math.min(Number(audio.volume) || 0, 1)) * playAudioMixerVolume("music");
    playAudioElement.play().catch(() => setStatus("Scene audio is ready after the next interaction."));
  }
  function uniquePlaySceneId(name = "scene") {
    const base = playSceneId(name);
    let id = base;
    let index = 2;
    while (state.playMode.scenes.some(scene => scene.id === id)) id = `${base}-${index++}`;
    return id;
  }
  function renderPlaySceneManager() {
    const scenes = state.playMode.scenes || [];
    if (playSceneSelect) {
      playSceneSelect.innerHTML = "";
      scenes.forEach(scene => {
        const option = document.createElement("option");
        option.value = scene.id;
        option.textContent = scene.name;
        playSceneSelect.appendChild(option);
      });
      playSceneSelect.value = state.playMode.activeSceneId;
    }
    const active = scenes.find(scene => scene.id === state.playMode.activeSceneId) || scenes[0];
    if (playSceneNameInput) playSceneNameInput.value = active?.name || "Scene";
    if (playSceneDeleteBtn) playSceneDeleteBtn.disabled = scenes.length <= 1;
    const position = scenes.indexOf(active);
    $("#play-scene-earlier").disabled = playRunning || position <= 0;
    $("#play-scene-later").disabled = playRunning || position < 0 || position >= scenes.length - 1;
    if (playAudioVolumeInput) playAudioVolumeInput.value = String(state.playMode.audio?.volume ?? 0.7);
    if (playAudioFileInput) playAudioFileInput.setAttribute("aria-label", state.playMode.audio?.name ? `Replace scene audio ${state.playMode.audio.name}` : "Choose scene audio");
    if (playInventoryList) {
      playInventoryList.innerHTML = "";
      (state.playMode.inventory || []).forEach((item, index) => {
        const row = document.createElement("div");
        row.className = "inventory-item";
        const label = document.createElement("span");
        label.textContent = item;
        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "Remove";
        remove.setAttribute("aria-label", `Remove ${item} from inventory`);
        remove.onclick = () => {
          pushHistory();
          state.playMode.inventory.splice(index, 1);
          renderPlaySceneManager();
          saveLocal();
        };
        row.append(label, remove);
        playInventoryList.appendChild(row);
      });
    }
    const targetValue = playPropTargetSceneSelect?.value || state.playMode.props[selectedPlayProp]?.targetSceneId || "";
    if (playPropTargetSceneSelect) {
      playPropTargetSceneSelect.innerHTML = '<option value="">No transition</option>';
      scenes.filter(scene => scene.id !== state.playMode.activeSceneId).forEach(scene => {
        const option = document.createElement("option");
        option.value = scene.id;
        option.textContent = scene.name;
        playPropTargetSceneSelect.appendChild(option);
      });
      playPropTargetSceneSelect.value = Array.from(playPropTargetSceneSelect.options).some(option => option.value === targetValue) ? targetValue : "";
    }
    const prefabValue = playPropPrefabSelect?.value || state.playMode.props[selectedPlayProp]?.prefabId || "";
    if (playPropPrefabSelect) {
      playPropPrefabSelect.innerHTML = '<option value="">No prefab</option>';
      (state.playMode.prefabs || []).forEach(prefab => {
        const option = document.createElement("option");
        option.value = prefab.id;
        option.textContent = prefab.name;
        playPropPrefabSelect.appendChild(option);
      });
      playPropPrefabSelect.value = Array.from(playPropPrefabSelect.options).some(option => option.value === prefabValue) ? prefabValue : "";
    }
    window.PixelBugAudioStudio?.render?.();
  }
  function allowPlaySceneTransition() {
    const now = performance.now();
    playSceneTransitionTimes = playSceneTransitionTimes.filter(time => now - time < 1000);
    if (playSceneTransitionTimes.length >= 12) {
      showPlayNodeMessage("Scene transition loop stopped.", 2200);
      return false;
    }
    playSceneTransitionTimes.push(now);
    return true;
  }
  function switchPlayScene(sceneId, runtime = false, entry = null) {
    const target = state.playMode.scenes.find(scene => scene.id === sceneId);
    if (!target || (!runtime && target.id === state.playMode.activeSceneId)) return false;
    if (runtime && !allowPlaySceneTransition()) return false;
    captureActivePlayScene();
    applyPlayScene(target);
    normalizeProject();
    selectedPlayProp = -1;
    selectedPlayLayer = 0;
    playDialogueActive = false;
    activeDialogueSourceId = "";
    resetPlayActor(false);
    voxelWorldTriggerEntered.clear();
    if (runtime && entry && state.playMode.worldType === "voxel3d") {
      const world = state.playMode.voxelWorld;
      if (entry.x != null && Number.isFinite(Number(entry.x))) voxelWorldActor.x = Math.max(.3, Math.min(world.width-.3, Number(entry.x)));
      if (entry.y != null && Number.isFinite(Number(entry.y))) voxelWorldActor.y = Math.max(0, Math.min(world.height, Number(entry.y)));
      if (entry.z != null && Number.isFinite(Number(entry.z))) voxelWorldActor.z = Math.max(.3, Math.min(world.depth-.3, Number(entry.z)));
    }
    if (runtime && entry && state.playMode.worldType !== "voxel3d") {
      const actorMetrics = playActorMetrics();
      const ground = Math.max(32, Math.min(Number(state.playMode.groundY) || playCanvas.height - 48, playCanvas.height - 8));
      if (entry.x != null && Number.isFinite(Number(entry.x))) playActor.x = Math.max(0, Math.min(playWorldWidth() - actorMetrics.w, Number(entry.x)));
      if (entry.y != null && Number.isFinite(Number(entry.y))) playActor.y = Math.max(0, Math.min(ground - actorMetrics.h, Number(entry.y)));
      playCameraX = Math.max(0, Math.min(playWorldWidth() - playCanvas.width, playActor.x - Math.round(playCanvas.width * 0.3)));
    }
    if (runtime) playTransitionCooldownUntil = performance.now() + 400;
    window.PixelBugNodeEditor?.resetEntered?.();
    renderPlayPanel();
    syncPlayAudio(playRunning);
    if (runtime) window.PixelBugNodeEditor?.runEvent?.("sceneStart", { sceneId: target.id, sceneName: target.name });
    if (!runtime) saveLocal();
    setStatus(`Scene changed to ${target.name}.`);
    return true;
  }
  function moveActivePlayScene(direction) {
    if (playRunning) return;
    const pm = state.playMode;
    const moved = window.PixelBugPlaySceneCollection.moveActive(pm, direction, () => {
      pushHistory();
      captureActivePlayScene();
    });
    if (!moved) return;
    renderPlayPanel();
    saveLocal();
    const index = pm.scenes.findIndex(scene => scene.id === pm.activeSceneId);
    $("#play-scene-order-status").textContent = `${pm.scenes[index].name} moved to position ${index + 1} of ${pm.scenes.length}.`;
    const button = $(direction < 0 ? "#play-scene-earlier" : "#play-scene-later");
    if (button.disabled) playSceneSelect.focus({preventScroll:true});
  }
  function addPlayScene(duplicate = false) {
    pushHistory();
    captureActivePlayScene();
    const scene = window.PixelBugPlaySceneCollection.add(state.playMode, duplicate, uniquePlaySceneId, playSceneSnapshot);
    applyPlayScene(scene);
    normalizeProject();
    selectedPlayProp = -1;
    resetPlayActor(false);
    renderPlayPanel();
    saveLocal();
    setStatus(duplicate ? "Scene duplicated." : "Scene added.");
  }
  function deleteActivePlayScene() {
    if (state.playMode.scenes.length <= 1) return;
    pushHistory();
    const next = window.PixelBugPlaySceneCollection.removeActive(state.playMode);
    if (!next) return;
    applyPlayScene(next);
    normalizeProject();
    selectedPlayProp = -1;
    resetPlayActor(false);
    renderPlayPanel();
    saveLocal();
    setStatus("Scene deleted.");
  }
  function renameActivePlayScene() {
    const scene = state.playMode.scenes.find(item => item.id === state.playMode.activeSceneId);
    if (!scene) return;
    scene.name = String(playSceneNameInput?.value || scene.name || "Scene").trim().slice(0, 40) || "Scene";
    captureActivePlayScene();
    renderPlaySceneManager();
    saveLocal();
  }
  function addInventoryItem() {
    const item = String(playInventoryInput?.value || "").trim().slice(0, 40);
    if (!item) return;
    if (!state.playMode.inventory.includes(item)) { pushHistory(); state.playMode.inventory.push(item); }
    if (playInventoryInput) playInventoryInput.value = "";
    renderPlaySceneManager();
    saveLocal();
    setStatus("Inventory item added.");
  }
  function saveSelectedPlayPrefab() {
    const prop = state.playMode.props[selectedPlayProp];
    if (!prop) { setStatus("Select an object before saving a prefab."); return; }
    pushHistory();
    const id = `prefab-${Date.now().toString(36)}`;
    const prefab = { id, name: `Prefab ${state.playMode.prefabs.length + 1}`, prop: { ...clone(prop), x: 0, y: 0, prefabId: id } };
    state.playMode.prefabs.push(prefab);
    prop.prefabId = id;
    normalizeProject();
    renderPlaySceneManager();
    syncSelectedPlayPropControls();
    saveLocal();
    setStatus("Prefab saved.");
  }
  function loadSceneAudio(file) {
    if (!file) return;
    const allowed = /^(audio\/(mpeg|wav|ogg|webm|mp4|x-m4a))$/i.test(file.type) || /\.(mp3|wav|ogg|webm|m4a)$/i.test(file.name);
    if (!allowed || file.size > 12 * 1024 * 1024) { setStatus("Choose an MP3, WAV, OGG, WebM, or M4A file no larger than 12 MB."); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const otherAudioChars = (state.playMode.scenes || []).filter(scene => scene.id !== state.playMode.activeSceneId).reduce((sum, scene) => sum + String(scene.audio?.dataUrl || "").length, 0);
      if (otherAudioChars + dataUrl.length > 64 * 1024 * 1024) { setStatus("Project audio storage is full. Keep embedded audio under 48 MB."); return; }
      pushHistory();
      state.playMode.audio = { name: String(file.name).slice(0, 80), dataUrl, volume: Math.max(0, Math.min(Number(playAudioVolumeInput?.value) || 0.7, 1)) };
      captureActivePlayScene();
      syncPlayAudio(playRunning);
      renderPlaySceneManager();
      saveLocal();
      setStatus("Scene audio loaded.");
    };
    reader.onerror = () => setStatus("Scene audio could not be read.");
    reader.readAsDataURL(file);
  }
  function playUiMod() {
    return normalizePlayUiMod(state.playMode?.ui || {});
  }

  return {
    clampPlayLayer, normalizePlayAudioRecord, normalizePlayAudioAsset, parsePlayUiModCode, stringifyPlayUiMod,
    projectWidth, projectHeight, projectLabel, syncProjectSizeAlias, playSceneSnapshot, captureActivePlayScene,
    applyPlayScene, stopPlayAudio, syncPlayAudio, renderPlaySceneManager, switchPlayScene, addPlayScene,
    deleteActivePlayScene, renameActivePlayScene, addInventoryItem, saveSelectedPlayPrefab, loadSceneAudio,
    playUiMod, moveActivePlayScene
  };
})();
