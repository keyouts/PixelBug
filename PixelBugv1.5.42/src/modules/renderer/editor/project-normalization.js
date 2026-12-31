const {
  normalizeProject, clampActive, activePreset
} = (() => {
  // Module state
  const MAX_PROJECT_LAYERS = 96;
  const MAX_LAYER_GROUPS = 48;

  function normalizeProject() {
    ensureProjectId(state);
    if (!Array.isArray(state.frames) || !state.frames.length) state.frames = freshProject(32).frames;
    state.frames = state.frames.slice(0, MAX_PROJECT_FRAMES).map(projectFrame => {
      const nextFrame = projectFrame && typeof projectFrame === "object" ? projectFrame : {};
      nextFrame.duration = Math.max(20, Math.min(Number(nextFrame.duration) || 120, 10000));
      nextFrame.tag = String(nextFrame.tag || "").slice(0, 32);
      nextFrame.layers = Array.isArray(nextFrame.layers) && nextFrame.layers.length ? nextFrame.layers.slice(0, MAX_PROJECT_LAYERS) : [newLayer(projectWidth(), "Layer 1", projectHeight())];
      return nextFrame;
    });
    if (!Array.isArray(state.palettePresets) || !state.palettePresets.length) {
      state.palettePresets = [{ name: "Base", colors: Array.isArray(state.palette) ? [...state.palette] : [...DEFAULT_PALETTE] }];
    }
    if (!Array.isArray(state.layerGroups)) state.layerGroups = [];
    state.layerGroups = state.layerGroups.filter(group => group && group.id).slice(0, MAX_LAYER_GROUPS).map((group, index) => ({ id: String(group.id).slice(0, 80), name: String(group.name || `Folder ${index + 1}`).slice(0, 40), collapsed: Boolean(group.collapsed) }));
    const groupIds = new Set(state.layerGroups.map(group => group.id));
    state.palettePresets = state.palettePresets.slice(0, MAX_PALETTE_PRESETS).map((preset, index) => ({
      name: String(preset.name || `Preset ${index + 1}`).slice(0, 48),
      colors: Array.isArray(preset.colors) && preset.colors.length ? preset.colors.filter(isHexColor).slice(0, 256) : [...DEFAULT_PALETTE]
    }));
    state.activePalettePreset = Math.max(0, Math.min(Number(state.activePalettePreset) || 0, state.palettePresets.length - 1));
    state.palette = state.palettePresets[state.activePalettePreset].colors;
    syncProjectSizeAlias(state);
    state.frames.forEach(projectFrame => projectFrame.layers.forEach(projectLayer => {
      if (!Array.isArray(projectLayer.pixels) || projectLayer.pixels.length !== projectHeight() || projectLayer.pixels.some(row => !Array.isArray(row) || row.length !== projectWidth())) projectLayer.pixels = resamplePixels(projectLayer.pixels || blankPixels(projectLayer.sourceSize || state.size || 32), projectWidth(), projectHeight());
      if (!Array.isArray(projectLayer.sourcePixels)) setLayerSource(projectLayer);
    }));
    state.tilemap = normalizeTilemapState(state.tilemap);
    state.voxelModel = normalizeVoxelModel(state.voxelModel || {});
    state.frames.forEach((projectFrame, frameIndex) => projectFrame.layers.forEach((projectLayer, layerIndex) => {
      projectLayer.blendMode = normalizeBlendMode(projectLayer.blendMode);
      projectLayer.groupId = groupIds.has(projectLayer.groupId) ? projectLayer.groupId : null;
      projectLayer.alphaLock = projectLayer.alphaLock === true;
      projectLayer.clipping = projectLayer.clipping === true;
      const linkedFrame = Number(projectLayer.linkedFrame);
      const linkedLayer = Number(projectLayer.linkedLayer);
      const validLink = Number.isInteger(linkedFrame) && linkedFrame >= 0 && linkedFrame < state.frames.length && Number.isInteger(linkedLayer) && linkedLayer >= 0 && linkedLayer < state.frames[linkedFrame].layers.length && !(linkedFrame === frameIndex && linkedLayer === layerIndex);
      projectLayer.linkedFrame = validLink ? linkedFrame : -1;
      projectLayer.linkedLayer = validLink ? linkedLayer : -1;
    }));
    if (!state.animation || typeof state.animation !== "object") state.animation = {};
    const sourceClips = Array.isArray(state.animation.clips) ? state.animation.clips : [];
    state.animation.clips = sourceClips.slice(0, 64).map((clip, index) => {
      const start = Math.max(0, Math.min(Number(clip?.start) || 0, state.frames.length - 1));
      const end = Math.max(start, Math.min(Number(clip?.end) || start, state.frames.length - 1));
      return { id: String(clip?.id || `clip-${index + 1}`).replace(/[^a-z0-9_-]+/gi, "-").slice(0, 48), name: String(clip?.name || `Clip ${index + 1}`).slice(0, 32), start, end, loop: ["loop", "once", "pingpong"].includes(clip?.loop) ? clip.loop : "loop" };
    });
    if (!state.animation.clips.length) state.animation.clips = [{ id: "clip-main", name: "Main", start: 0, end: state.frames.length - 1, loop: "loop" }];
    if (!state.animation.clips.some(clip => clip.id === state.animation.activeClipId)) state.animation.activeClipId = state.animation.clips[0].id;
    if (!state.playMode || typeof state.playMode !== "object") state.playMode = { idleFrame: 0, walkFrame: 0, jumpFrame: 0, sceneWidth: 640, sceneHeight: 360, worldWidth: 1600, groundY: 300, actorScale: 3, moveSpeed: 3, jumpStrength: 8, gravity: 0.45, objectSnap: 1, backgroundFrame: -1, backgroundScale: "cover", showGridOverlay: true, cameraFollow: true, autoScroll: false, scrollSpeed: 1.25, sceneryFrame: -1, sceneryScale: 3, scenerySpeed: 0.45, sceneryY: 248, visualLayers: defaultPlayVisualLayers(), props: [] };
    state.playMode.idleFrame = Math.max(0, Math.min(Number(state.playMode.idleFrame) || 0, state.frames.length - 1));
    state.playMode.walkFrame = Math.max(0, Math.min(Number(state.playMode.walkFrame) || state.playMode.idleFrame, state.frames.length - 1));
    state.playMode.jumpFrame = Math.max(0, Math.min(Number(state.playMode.jumpFrame) || state.playMode.idleFrame, state.frames.length - 1));
    ["runFrame", "riseFrame", "fallFrame"].forEach(key => {
      if (state.playMode[key] != null) state.playMode[key] = Math.max(0, Math.min(Number(state.playMode[key]) || 0, state.frames.length - 1));
    });
    ["acceleration", "friction"].forEach(key => { state.playMode[key] = Math.max(0, Math.min(Number(state.playMode[key]) || 0, 120)); });
    state.playMode.variableJump = state.playMode.variableJump === true;
    for (const key of ["idleClip", "runClip", "leftClip", "rightClip", "upClip", "downClip", ...playExtraClipKeys]) state.playMode[key] = window.PixelBugPlayRuntimeCore.parseClip(state.playMode[key], state.frames.length).join(",");
    window.PixelBugPlayAnimationEditor.normalize(state.playMode,state.frames.length,window.PixelBugPlayRuntimeCore);
    state.playMode.clipFrameTicks = Math.max(2, Math.min(Number(state.playMode.clipFrameTicks) || 8, 60));
    state.playMode.sceneWidth = Math.max(160, Math.min(Number(state.playMode.sceneWidth) || 640, 4096));
    state.playMode.sceneHeight = Math.max(120, Math.min(Number(state.playMode.sceneHeight) || 360, 2160));
    state.playMode.worldWidth = Math.max(state.playMode.sceneWidth, Math.min(Number(state.playMode.worldWidth) || Math.max(1600, state.playMode.sceneWidth), 20000));
    state.playMode.groundY = Math.max(32, Math.min(Number(state.playMode.groundY) || Math.round(state.playMode.sceneHeight * 0.84), state.playMode.sceneHeight - 8));
    state.playMode.actorScale = Math.max(0.5, Math.min(Number(state.playMode.actorScale) || 3, 32));
    state.playMode.moveSpeed = Math.max(0.25, Math.min(Number(state.playMode.moveSpeed) || 3, 20));
    state.playMode.jumpStrength = Math.max(0.5, Math.min(Number(state.playMode.jumpStrength) || 8, 30));
    state.playMode.gravity = Math.max(0.05, Math.min(Number(state.playMode.gravity) || 0.45, 4));
    state.playMode.objectSnap = [1, 4, 8, 16, 32].includes(Number(state.playMode.objectSnap)) ? Number(state.playMode.objectSnap) : 1;
    state.playMode.worldType = state.playMode.worldType === "voxel3d" ? "voxel3d" : "sidescroller";
    state.playMode.voxelWorld = state.playMode.voxelWorld || state.playMode.worldType === "voxel3d" ? window.PixelBugPlayVoxelWorld.normalize(state.playMode.voxelWorld) : null;
    state.playMode.backgroundFrame = Number.isFinite(Number(state.playMode.backgroundFrame)) ? Math.max(-1, Math.min(Number(state.playMode.backgroundFrame), state.frames.length - 1)) : -1;
    state.playMode.backgroundScale = ["cover", "contain", "stretch", "tile"].includes(state.playMode.backgroundScale) ? state.playMode.backgroundScale : "cover";
    state.playMode.voxelBackgroundAssetId = String(state.playMode.voxelBackgroundAssetId || "").slice(0, 48);
    state.playMode.voxelBackgroundYaw = window.PixelBugPlayVoxelAssets.quarterTurn(state.playMode.voxelBackgroundYaw);
    state.playMode.showGridOverlay = state.playMode.showGridOverlay !== false;
    state.playMode.cameraFollow = state.playMode.cameraFollow !== false;
    state.playMode.autoScroll = state.playMode.autoScroll === true;
    state.playMode.scrollSpeed = Math.max(0, Math.min(Number(state.playMode.scrollSpeed) || 1.25, 20));
    state.playMode.sceneryFrame = Number.isFinite(Number(state.playMode.sceneryFrame)) ? Math.max(-1, Math.min(Number(state.playMode.sceneryFrame), state.frames.length - 1)) : -1;
    state.playMode.sceneryScale = Math.max(0.5, Math.min(Number(state.playMode.sceneryScale) || 3, 32));
    state.playMode.scenerySpeed = Math.max(-4, Math.min(Number(state.playMode.scenerySpeed) || 0.45, 4));
    state.playMode.sceneryY = clampFiniteNumber(state.playMode.sceneryY, Math.max(0, state.playMode.groundY - projectHeight() * state.playMode.sceneryScale), -1024, 2160);
    if (!Array.isArray(state.playMode.visualLayers)) {
      state.playMode.visualLayers = defaultPlayVisualLayers();
      if (Number(state.playMode.backgroundFrame) >= 0) state.playMode.visualLayers[0].frame = Number(state.playMode.backgroundFrame);
      if (Number(state.playMode.sceneryFrame) >= 0) {
        state.playMode.visualLayers[2].frame = Number(state.playMode.sceneryFrame);
        state.playMode.visualLayers[2].scale = state.playMode.sceneryScale;
        state.playMode.visualLayers[2].parallax = state.playMode.scenerySpeed;
        state.playMode.visualLayers[2].y = state.playMode.sceneryY;
      }
    }
    state.playMode.visualLayers = defaultPlayVisualLayers().map((base, index) => clampPlayLayer({ ...base, ...(state.playMode.visualLayers[index] || {}) }, index));
    selectedPlayLayer = Math.max(0, Math.min(Number(selectedPlayLayer) || 0, state.playMode.visualLayers.length - 1));
    if (!Array.isArray(state.playMode.voxelAssets)) state.playMode.voxelAssets = [];
    // Shared library
    state.playMode.voxelAssets = state.playMode.voxelAssets.filter(asset => asset && typeof asset === "object").slice(0, 32)
      .map((asset, index) => window.PixelBugPlayVoxelAssets.normalizeAsset(asset, index));
    state.playMode.spriteAssets = window.PixelBugPlayCustomAssetImport.normalizeSpriteAssets(state.playMode.spriteAssets, state.frames.length);
    state.playMode.voxelActorAssetId = String(state.playMode.voxelActorAssetId || "").slice(0, 48);
    ["voxelIdlePoseId", "voxelWalkPoseId", "voxelJumpPoseId"].forEach(field => { state.playMode[field] = String(state.playMode[field] || "").slice(0, 48); });
    ["voxelIdlePoseClip", "voxelWalkPoseClip"].forEach(field => { state.playMode[field] = String(state.playMode[field] || "").split(",").slice(0, 12).map(s => s.trim()).filter(s => /^[a-z0-9_-]{1,48}$/i.test(s)).join(","); });
    state.playMode.voxelPoseClipTicks = Math.max(2, Math.min(60, Math.floor(Number(state.playMode.voxelPoseClipTicks) || 8)));
    if (!Array.isArray(state.playMode.props)) state.playMode.props = [];
    state.playMode.props = state.playMode.props
      .filter(prop => Number.isFinite(Number(prop.frame)))
      .map((prop, index) => ({
        frame: Math.max(0, Math.min(Number(prop.frame) || 0, state.frames.length - 1)),
        voxelAssetId: String(prop.voxelAssetId || "").slice(0, 48),
        voxelYaw: window.PixelBugPlayVoxelAssets.quarterTurn(prop.voxelYaw),
        voxelPoseId: String(prop.voxelPoseId || "").slice(0, 48),
        x: Number(prop.x) || 0,
        y: Number(prop.y) || 0,
        scale: Math.max(1, Math.min(Number(prop.scale) || state.playMode.actorScale, 16)),
        solid: prop.solid !== false,
        voxelInFront: prop.voxelInFront === true,
        dialogueCharacterId: typeof prop.dialogueCharacterId === "string" ? prop.dialogueCharacterId : "",
        nodeTriggerId: String(prop.nodeTriggerId || `prop-${index + 1}`).replace(/\s+/g, "-").slice(0, 32) || `prop-${index + 1}`,
        openVariable: typeof prop.openVariable === "string" ? prop.openVariable.slice(0, 32) : "",
        targetSceneId: typeof prop.targetSceneId === "string" ? prop.targetSceneId.slice(0, 48) : "",
        targetX: prop.targetX != null && Number.isFinite(Number(prop.targetX)) ? Math.max(0, Math.min(Number(prop.targetX), 20000)) : null,
        targetY: prop.targetY != null && Number.isFinite(Number(prop.targetY)) ? Math.max(0, Math.min(Number(prop.targetY), 2160)) : null,
        prefabId: typeof prop.prefabId === "string" ? prop.prefabId.slice(0, 48) : "",
        componentKind: window.PixelBugPlayGameplayComponents.normalizeKind(prop.componentKind),
        componentItem: String(prop.componentItem || "").replace(/[^a-z0-9_-]/gi, "-").slice(0, 40),
        ...window.PixelBugPlayComponentMotion.settings(prop, state.frames.length)
      }));
    selectedPlayProp = Math.max(-1, Math.min(selectedPlayProp, state.playMode.props.length - 1));
    if (!state.playMode.dialogue || typeof state.playMode.dialogue !== "object") state.playMode.dialogue = defaultDialogueState();
    state.playMode.dialogue.enabled = state.playMode.dialogue.enabled !== false;
    state.playMode.dialogue.typewriter = state.playMode.dialogue.typewriter !== false;
    if (!Array.isArray(state.playMode.dialogue.characters) || !state.playMode.dialogue.characters.length) {
      const defaults = defaultDialogueState();
      state.playMode.dialogue.characters = defaults.characters;
    }
    state.playMode.dialogue.characters = state.playMode.dialogue.characters.map((character, index) => {
      const role = character.role === "actor" || index === 0 ? "actor" : "npc";
      return {
        id: String(character.id || `char-${index + 1}`),
        name: String(character.name || character.speaker || (role === "actor" ? "Character A" : `NPC ${index}`)).slice(0, 32),
        frame: Math.max(0, Math.min(Number(character.frame) || 0, state.frames.length - 1)),
        position: ["left", "center", "right"].includes(character.position) ? character.position : index % 2 ? "right" : "left",
        role,
        scale: Math.max(1, Math.min(Number(character.scale) || 3, 16)),
        flip: character.flip === true,
        visible: role === "actor" ? false : character.visible !== false,
        startLine: role === "actor" ? 0 : Math.max(0, Math.min(Number(character.startLine) || 0, Math.max(0, state.playMode.dialogue.lines?.length - 1 || 0)))
      };
    });
    if (!state.playMode.dialogue.characters.some(character => character.role === "actor")) state.playMode.dialogue.characters[0].role = "actor";
    const validCharacterIds = new Set(state.playMode.dialogue.characters.map(character => character.id));
    state.playMode.props.forEach(prop => {
      if (prop.dialogueCharacterId && !validCharacterIds.has(prop.dialogueCharacterId)) prop.dialogueCharacterId = "";
    });
    selectedDialogueCharacter = Math.max(0, Math.min(Number(selectedDialogueCharacter) || 0, state.playMode.dialogue.characters.length - 1));
    if (!Array.isArray(state.playMode.dialogue.lines) || !state.playMode.dialogue.lines.length) state.playMode.dialogue.lines = defaultDialogueState().lines;
    const fallbackCharacter = state.playMode.dialogue.characters[0];
    const sourceDialogueLines = state.playMode.dialogue.lines;
    state.playMode.dialogue.lines = sourceDialogueLines.map((line, index) => {
      const idMatch = state.playMode.dialogue.characters.find(character => character.id === line.characterId);
      const nameMatch = state.playMode.dialogue.characters.find(character => character.name === line.speaker);
      const matched = idMatch || nameMatch || fallbackCharacter;
      const rawNext = Number(line.nextLine);
      const nextLine = Number.isFinite(rawNext) ? Math.max(-1, Math.min(rawNext, sourceDialogueLines.length - 1)) : index < sourceDialogueLines.length - 1 ? index + 1 : -1;
      return {
        characterId: matched.id,
        speaker: String(line.speaker || matched.name || "Character").slice(0, 32),
        text: String(line.text || "").slice(0, 260),
        frame: Math.max(0, Math.min(Number(line.frame ?? matched.frame) || 0, state.frames.length - 1)),
        nextLine
      };
    });
    state.playMode.dialogue.currentLine = Math.max(0, Math.min(Number(state.playMode.dialogue.currentLine) || 0, state.playMode.dialogue.lines.length - 1));
    state.playMode.ui = normalizePlayUiMod(state.playMode.ui || {});
    if (!state.playMode.variables || typeof state.playMode.variables !== "object" || Array.isArray(state.playMode.variables)) state.playMode.variables = {};
    state.playMode.variables = Object.fromEntries(Object.entries(state.playMode.variables).slice(0, 128).map(([key, value]) => [String(key).slice(0, 32), String(value).slice(0, 120)]));
    if (!Array.isArray(state.playMode.inventory)) state.playMode.inventory = [];
    state.playMode.inventory = [...new Set(state.playMode.inventory.map(item => String(item || "").trim().slice(0, 40)).filter(Boolean))].slice(0, 64);
    if (!Array.isArray(state.playMode.prefabs)) state.playMode.prefabs = [];
    state.playMode.prefabs = state.playMode.prefabs.filter(item => item && typeof item === "object").slice(0, 64).map((item, index) => ({ id: String(item.id || `prefab-${index + 1}`).replace(/[^a-z0-9_-]+/gi, "-").slice(0, 48), name: String(item.name || `Prefab ${index + 1}`).slice(0, 40), prop: { frame: Math.max(0, Math.min(Number(item.prop?.frame) || 0, state.frames.length - 1)), voxelAssetId: String(item.prop?.voxelAssetId || "").slice(0, 48), voxelYaw: window.PixelBugPlayVoxelAssets.quarterTurn(item.prop?.voxelYaw), voxelPoseId: String(item.prop?.voxelPoseId || "").slice(0, 48), x: Number(item.prop?.x) || 0, y: Number(item.prop?.y) || 0, scale: Math.max(1, Math.min(Number(item.prop?.scale) || 3, 16)), solid: item.prop?.solid !== false, voxelInFront: item.prop?.voxelInFront === true, dialogueCharacterId: String(item.prop?.dialogueCharacterId || "").slice(0, 48), nodeTriggerId: String(item.prop?.nodeTriggerId || `prefab-${index + 1}`).replace(/\s+/g, "-").slice(0, 32), openVariable: String(item.prop?.openVariable || "").slice(0, 32), targetSceneId: String(item.prop?.targetSceneId || "").slice(0, 48), targetX: item.prop?.targetX != null && Number.isFinite(Number(item.prop.targetX)) ? Math.max(0, Math.min(Number(item.prop.targetX), 20000)) : null, targetY: item.prop?.targetY != null && Number.isFinite(Number(item.prop.targetY)) ? Math.max(0, Math.min(Number(item.prop.targetY), 2160)) : null, prefabId: String(item.id || `prefab-${index + 1}`).slice(0, 48) } }));
    if (!Array.isArray(state.playMode.audioLibrary)) state.playMode.audioLibrary = [];
    const audioIds = new Set();
    const audioHelper = window.PixelBugAudioStudio?.helpers;
    const projectAudioLimit = audioHelper?.MAX_PROJECT_AUDIO_BYTES || 48 * 1024 * 1024;
    let audioBytes = 0;
    state.playMode.audioLibrary = state.playMode.audioLibrary.filter(item => item && typeof item === "object").slice(0, 48).map((item, index) => {
      const asset = normalizePlayAudioAsset(item, index);
      let id = asset.id || `audio-${index + 1}`;
      let suffix = 2;
      while (audioIds.has(id)) id = `${asset.id || "audio"}-${suffix++}`.slice(0, 48);
      asset.id = id;
      audioIds.add(id);
      const assetBytes = audioHelper?.dataUrlByteLength ? audioHelper.dataUrlByteLength(asset.dataUrl) : Math.floor(asset.dataUrl.length * 3 / 4);
      if (audioBytes + assetBytes > projectAudioLimit) asset.dataUrl = "";
      else audioBytes += assetBytes;
      return asset;
    }).filter(asset => asset.dataUrl);
    const mixer = state.playMode.audioMixer && typeof state.playMode.audioMixer === "object" ? state.playMode.audioMixer : {};
    state.playMode.audioMixer = window.PixelBugAudioStudio?.helpers?.normalizeMixer ? window.PixelBugAudioStudio.helpers.normalizeMixer(mixer) : { master: Math.max(0, Math.min(Number(mixer.master ?? 1), 1)), music: Math.max(0, Math.min(Number(mixer.music ?? 0.85), 1)), sfx: Math.max(0, Math.min(Number(mixer.sfx ?? 1), 1)), muteMusic: mixer.muteMusic === true, muteSfx: mixer.muteSfx === true };
    state.playMode.audio = normalizePlayAudioRecord(state.playMode.audio);
    if (!Array.isArray(state.playMode.scenes)) state.playMode.scenes = [];
    state.playMode.scenes = state.playMode.scenes.filter(scene => scene && typeof scene === "object").slice(0, 24).map((scene, index) => {
      const normalized = playSceneSnapshot(scene, scene.id || `scene-${index + 1}`, scene.name || `Scene ${index + 1}`);
      // Legacy bindings
      if (!Object.prototype.hasOwnProperty.call(scene, "voxelActorAssetId")) {
        for (const field of ["voxelActorAssetId", "voxelIdlePoseId", "voxelWalkPoseId", "voxelJumpPoseId", "voxelIdlePoseClip", "voxelWalkPoseClip", "voxelPoseClipTicks"])
          delete normalized[field];
      }
      return normalized;
    });
    if (!state.playMode.scenes.length) state.playMode.scenes = [playSceneSnapshot(state.playMode, state.playMode.activeSceneId || "scene-main", "Scene 1")];
    if (!state.playMode.scenes.some(scene => scene.id === state.playMode.activeSceneId)) state.playMode.activeSceneId = state.playMode.scenes[0].id;
    const validAudioIds = new Set(state.playMode.audioLibrary.map(asset => asset.id));
    if (state.playMode.audio.assetId && !validAudioIds.has(state.playMode.audio.assetId)) state.playMode.audio.assetId = "";
    state.playMode.scenes.forEach(scene => { if (scene.audio?.assetId && !validAudioIds.has(scene.audio.assetId)) scene.audio.assetId = ""; });
    state.playMode.props.forEach(prop => {
      prop.targetSceneId = state.playMode.scenes.some(scene => scene.id === prop.targetSceneId) && prop.targetSceneId !== state.playMode.activeSceneId ? prop.targetSceneId : "";
      prop.prefabId = state.playMode.prefabs.some(prefab => prefab.id === prop.prefabId) ? prop.prefabId : "";
    });
    if (!state.playMode.checkpoint || typeof state.playMode.checkpoint !== "object") state.playMode.checkpoint = null;
    else state.playMode.checkpoint = { sceneId: state.playMode.scenes.some(scene => scene.id === state.playMode.checkpoint.sceneId) ? state.playMode.checkpoint.sceneId : state.playMode.activeSceneId, x: Number(state.playMode.checkpoint.x) || 24, y: Number(state.playMode.checkpoint.y) || 96 };

  }
  function clampActive() { normalizeProject(); state.activeFrame = Math.max(0, Math.min(state.activeFrame, state.frames.length - 1)); state.activeLayer = Math.max(0, Math.min(state.activeLayer, frame().layers.length - 1)); state.activePalettePreset = Math.max(0, Math.min(state.activePalettePreset || 0, state.palettePresets.length - 1)); state.palette = state.palettePresets[state.activePalettePreset].colors; }
  function activePreset() { normalizeProject(); return state.palettePresets[state.activePalettePreset]; }

  return {
    normalizeProject, clampActive, activePreset
  };
})();
