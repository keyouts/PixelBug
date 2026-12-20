const {
  playWorldWidth, clampPlayCamera, updatePlayCamera, screenX, worldX, currentDialogueLine,
  dialogueCharacterById, selectedDialogueLineCharacter, applyDialogueCharacterToCurrentLine,
  interactionDialogueCharacters, interactionCharacterOptions, standaloneDialogueCharacters,
  closeRuntimeDialogue, resetDialogueTypewriter, hidePlayNodeMessageBox, syncPlayNodeMessageBox,
  isPlayVoxelWorld, syncPlayVoxelTurntable, renderPlayVoxelWorldControls, paintPlayVoxelWorld,
  wirePlayVoxelWorldControls, drawPlayScene
} = (() => {
  // Module state
  let playNodeMessageBox = null;
  let playNodeMessageTimer = 0;
  let voxelWorldTurntableFrame = 0;
  let voxelWorldTurntableTime = 0;

  // Camera policy
  function playWorldWidth() { return window.PixelBugPlayViewportController.worldWidth(state.playMode, playCanvas?.width || 640); }
  function clampPlayCamera() { playCameraX = window.PixelBugPlayViewportController.clampCamera(playCameraX, playWorldWidth(), playCanvas.width); }
  function updatePlayCamera(seconds = 0, pushActor = false) {
    if (!playCanvas) return;
    const actorBox = playActorRect();
    const result = window.PixelBugPlayViewportController.updateCamera({
      cameraX: playCameraX, actorX: playActor.x, actorWidth: actorBox.w,
      canvasWidth: playCanvas.width, maxWorldWidth: playWorldWidth(),
      running: playRunning, seconds, follow: state.playMode.cameraFollow !== false,
      autoScroll: state.playMode.autoScroll === true, scrollSpeed: playPhysics().scrollSpeed,
      smoothingAlpha: window.PixelBugPlayRuntimeCore.smoothingAlpha
    });
    playCameraX = result.cameraX;
    if (pushActor && result.actorPush > 0) playActor.x = Math.max(0, Math.min(playWorldWidth() - actorBox.w, playActor.x + result.actorPush));
  }
  function screenX(x) { return window.PixelBugPlayViewportController.screenX(x, playCameraX); }
  function worldX(x) { return window.PixelBugPlayViewportController.worldX(x, playCameraX); }
  // Scenery art
  function drawPlayGrid(ground) {
    const grid = 32;
    playCtx.strokeStyle = canvasInkColor();
    playCtx.lineWidth = 2;
    playCtx.globalAlpha = isDarkTheme() ? 0.26 : 0.11;
    const startX = -((playCameraX % grid) + grid) % grid;
    for (let x = startX; x < playCanvas.width; x += grid) {
      playCtx.beginPath();
      playCtx.moveTo(Math.round(x), 0);
      playCtx.lineTo(Math.round(x), playCanvas.height);
      playCtx.stroke();
    }
    for (let y = 0; y < playCanvas.height; y += grid) {
      playCtx.beginPath();
      playCtx.moveTo(0, y);
      playCtx.lineTo(playCanvas.width, y);
      playCtx.stroke();
    }
    playCtx.globalAlpha = 1;
    playCtx.fillStyle = canvasInkColor();
    playCtx.fillRect(0, ground, playCanvas.width, 4);
    playCtx.globalAlpha = 0.35;
    playCtx.fillRect(0, ground + 14, playCanvas.width, 4);
    playCtx.globalAlpha = 1;
  }
  function drawDefaultSky(ground) {
    const bg = canvasBackgroundColor();
    playCtx.fillStyle = bg;
    playCtx.fillRect(0, 0, playCanvas.width, playCanvas.height);
    playCtx.globalAlpha = isDarkTheme() ? 0.18 : 0.08;
    playCtx.fillStyle = canvasInkColor();
    for (let i = 0; i < 18; i++) {
      const x = Math.round((i * 173 - playCameraX * 0.18) % (playCanvas.width + 160)) - 80;
      const y = 24 + (i * 37) % Math.max(40, ground - 80);
      playCtx.fillRect(x, y, 3, 3);
    }
    playCtx.globalAlpha = 1;
  }
  function drawScrollingTile(tileCanvas, y, scale, parallax, alpha = 1) {
    const w = Math.max(1, Math.round(tileCanvas.width * scale));
    const h = Math.max(1, Math.round(tileCanvas.height * scale));
    const scrollX = playCameraX;
    const offset = ((scrollX * parallax) % w + w) % w;
    playCtx.globalAlpha = alpha;
    for (let x = -offset - w; x < playCanvas.width + w; x += w) {
      playCtx.drawImage(tileCanvas, Math.round(x), Math.round(y), w, h);
    }
    playCtx.globalAlpha = 1;
  }
  function drawPlayVisualLayer(layer) {
    if (!layer || layer.visible === false || Number(layer.frame) < 0 || Number(layer.frame) >= state.frames.length) return false;
    const layerCanvas = frameCanvas(Number(layer.frame));
    if (layer.role === "overlay") {
      const ratio = Math.max(playCanvas.width / layerCanvas.width, playCanvas.height / layerCanvas.height);
      const w = Math.max(1, Math.round(layerCanvas.width * ratio));
      const h = Math.max(1, Math.round(layerCanvas.height * ratio));
      const x = Math.round((playCanvas.width - w) / 2);
      const y = Math.round((playCanvas.height - h) / 2);
      playCtx.save();
      playCtx.globalAlpha = Math.max(0, Math.min(Number(layer.opacity ?? 1), 1));
      playCtx.imageSmoothingEnabled = false;
      playCtx.drawImage(layerCanvas, x, y, w, h);
      playCtx.restore();
      return true;
    }
    const scale = Math.max(0.5, Math.min(Number(layer.scale) || 3, 32));
    const alpha = Math.max(0, Math.min(Number(layer.opacity ?? 1), 1));
    playCtx.globalAlpha = alpha;
    if (layer.repeatX !== false || layer.fit === "tile") {
      drawScrollingTile(layerCanvas, finiteNumber(layer.y, 0), scale, finiteNumber(layer.parallax, 0), alpha);
      playCtx.globalAlpha = 1;
      return true;
    }
    const ratio = layer.fit === "stretch" ? null : layer.fit === "contain" ? Math.min(playCanvas.width / layerCanvas.width, playCanvas.height / layerCanvas.height) : Math.max(playCanvas.width / layerCanvas.width, playCanvas.height / layerCanvas.height);
    const w = layer.fit === "stretch" ? playCanvas.width : Math.max(1, Math.round(layerCanvas.width * ratio));
    const h = layer.fit === "stretch" ? playCanvas.height : Math.max(1, Math.round(layerCanvas.height * ratio));
    const x = Math.round((playCanvas.width - w) / 2 - playCameraX * (Number(layer.parallax) || 0));
    const y = Number.isFinite(Number(layer.y)) ? Number(layer.y) : (layer.fit === "stretch" ? 0 : Math.round((playCanvas.height - h) / 2));
    playCtx.drawImage(layerCanvas, x, Math.round(y), w, h);
    playCtx.globalAlpha = 1;
    return true;
  }
  // Layer drawing
  function drawPlayVisualLayers(role = null) {
    let drew = false;
    (state.playMode.visualLayers || []).forEach(layer => {
      const layerRole = layer?.role || "background";
      if ((role === null || layerRole === role) && drawPlayVisualLayer(layer)) drew = true;
    });
    return drew;
  }
  function drawPlayBackground() {
    const bgIndex = Number(state.playMode.backgroundFrame);
    if (bgIndex < 0 || bgIndex >= state.frames.length) return false;
    const bgCanvas = frameCanvas(bgIndex);
    const mode = state.playMode.backgroundScale || "cover";
    if (mode === "stretch") {
      playCtx.drawImage(bgCanvas, 0, 0, playCanvas.width, playCanvas.height);
      return true;
    }
    if (mode === "tile") {
      drawScrollingTile(bgCanvas, 0, Math.max(1, Math.round(playScale())), 0.22, 1);
      return true;
    }
    const ratio = mode === "contain" ? Math.min(playCanvas.width / bgCanvas.width, playCanvas.height / bgCanvas.height) : Math.max(playCanvas.width / bgCanvas.width, playCanvas.height / bgCanvas.height);
    const w = Math.max(1, Math.round(bgCanvas.width * ratio));
    const h = Math.max(1, Math.round(bgCanvas.height * ratio));
    const x = Math.round((playCanvas.width - w) / 2 - playCameraX * 0.08);
    const y = Math.round((playCanvas.height - h) / 2);
    playCtx.drawImage(bgCanvas, x, y, w, h);
    if (x > 0) playCtx.drawImage(bgCanvas, x - w, y, w, h);
    if (x + w < playCanvas.width) playCtx.drawImage(bgCanvas, x + w, y, w, h);
    return true;
  }
  function currentDialogueLine() {
    if(!playRunning)normalizeProject();
    return state.playMode.dialogue.lines[state.playMode.dialogue.currentLine] || state.playMode.dialogue.lines[0];
  }
  function dialogueCharacterById(id) {
    if(!playRunning)normalizeProject();
    return state.playMode.dialogue.characters.find(character => character.id === id) || state.playMode.dialogue.characters[0];
  }
  function dialogueCharacterExact(id) {
    if(!playRunning)normalizeProject();
    return state.playMode.dialogue.characters.find(character => character.id === id) || null;
  }
  function selectedDialogueLineCharacter(line = currentDialogueLine()) {
    if(!playRunning)normalizeProject();
    const selectedId = String(dialogueCharacterSelect?.value || "");
    const selected = state.playMode.dialogue.characters.find(character => character.id === selectedId);
    const assigned = state.playMode.dialogue.characters.find(character => character.id === line?.characterId);
    return selected || assigned || state.playMode.dialogue.characters[0];
  }
  function applyDialogueCharacterToCurrentLine(characterId) {
    normalizeProject();
    const dialogue = state.playMode.dialogue;
    const character = dialogue.characters.find(item => item.id === characterId);
    const line = currentDialogueLine();
    if (!character || !line) return;
    const currentFrame = Number.isFinite(Number(line.frame)) ? Number(line.frame) : Number(character.frame) || 0;
    line.characterId = character.id;
    line.speaker = character.name || "Character";
    line.frame = Math.max(0, Math.min(currentFrame, state.frames.length - 1));
    if (dialogueSpeakerInput) dialogueSpeakerInput.value = line.speaker;
    if (dialogueFrameSelect) dialogueFrameSelect.value = String(line.frame);
    if (dialogueCharacterSelect) dialogueCharacterSelect.value = character.id;
    resetDialogueTypewriter();
    renderDialogueNodeTree();
    drawPlayScene();
    saveLocal();
    window.PixelBugNodeEditor?.render?.();
  }
  function interactionDialogueCharacters() {
    normalizeProject();
    return state.playMode.dialogue.characters.filter(character => character.role !== "actor" && character.visible !== false);
  }
  function interactionCharacterOptions(sceneId = state.playMode.activeSceneId) {
    return (window.PixelBugPlayWorkspace?.characterOptions?.(state.playMode, sceneId) || []).map(character => ({ ...character, label: `${character.name}${sceneId === "" ? ` · ${character.sceneName}` : ""} · starts at text event ${character.startLine + 1}` }));
  }
  function standaloneDialogueCharacters() {
    const assigned = new Set(state.playMode.props.map(prop => prop.dialogueCharacterId).filter(Boolean));
    return interactionDialogueCharacters().filter(character => !assigned.has(character.id));
  }
  function isDialogueVisible() {
    const dialogue = state.playMode.dialogue;
    if (!dialogue || dialogue.enabled === false) return false;
    return playRunning ? playDialogueActive : true;
  }
  function closeRuntimeDialogue(message = "Dialogue closed.") {
    const complete = playDialogueCompleteCallback;
    playDialogueCompleteCallback = null;
    playDialogueActive = false;
    activeDialogueSourceId = "";
    drawPlayScene();
    setStatus(message);
    if (typeof complete === "function") window.setTimeout(complete, 0);
  }
  function drawDialogueCharacters() {
    const dialogue = state.playMode.dialogue;
    if (!playCtx || !dialogue) return;
    const ground = Math.max(32, Math.min(Number(state.playMode.groundY) || playCanvas.height - 48, playCanvas.height - 8));
    const slots = { left: 0.24, center: 0.5, right: 0.76 };
    standaloneDialogueCharacters().forEach(character => {
      const scale = Math.max(1, Math.min(Number(character.scale) || 3, 16));
      const metrics = playObjectMetrics(character.frame, scale);
      const worldX = playWorldWidth() * (slots[character.position] || 0.5) - metrics.w / 2;
      const x = screenX(worldX);
      const y = Math.round(ground - metrics.h);
      playCtx.save();
      playCtx.globalAlpha = 1;
      playCtx.imageSmoothingEnabled = false;
      if (character.flip) {
        playCtx.translate(x + metrics.w, y);
        playCtx.scale(-1, 1);
        playCtx.drawImage(metrics.canvas, metrics.sx, metrics.sy, metrics.sw, metrics.sh, 0, 0, metrics.w, metrics.h);
      } else {
        playCtx.drawImage(metrics.canvas, metrics.sx, metrics.sy, metrics.sw, metrics.sh, x, y, metrics.w, metrics.h);
      }
      playCtx.restore();
    });
  }
  function wrapDialogueText(ctx, text, maxWidth) {
    const words = String(text || "").split(/\s+/).filter(Boolean);
    const lines = [];
    let line = "";
    words.forEach(word => {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = test;
      }
    });
    if (line) lines.push(line);
    return lines.length ? lines : [""];
  }
  function resetDialogueTypewriter() {
    dialogueTypewriterStart = performance.now();
    dialogueRevealChars = 0;
  }
  function ensurePlayNodeMessageBox() {
    if (playNodeMessageBox && document.body.contains(playNodeMessageBox)) return playNodeMessageBox;
    playNodeMessageBox = document.createElement("div");
    playNodeMessageBox.className = "play-node-message-box";
    playNodeMessageBox.setAttribute("role", "status");
    playNodeMessageBox.setAttribute("aria-live", "polite");
    playNodeMessageBox.hidden = true;
    playCanvas?.insertAdjacentElement("afterend", playNodeMessageBox);
    return playNodeMessageBox;
  }
  function hidePlayNodeMessageBox() {
    if (playNodeMessageTimer) window.clearTimeout(playNodeMessageTimer);
    playNodeMessageTimer = 0;
    if (playNodeMessageBox) {
      playNodeMessageBox.hidden = true;
      playNodeMessageBox.textContent = "";
    }
  }
  function syncPlayNodeMessageBox() {
    const remaining = playNodeMessageUntil - performance.now();
    if (!playNodeMessageText || remaining <= 0) { hidePlayNodeMessageBox(); return; }
    const box = ensurePlayNodeMessageBox();
    box.textContent = playNodeMessageText;
    box.hidden = false;
    if (playNodeMessageTimer) window.clearTimeout(playNodeMessageTimer);
    playNodeMessageTimer = window.setTimeout(hidePlayNodeMessageBox, Math.max(250, remaining));
  }
  function drawPlayNodeMessage() {
    if (!playCtx || !playNodeMessageText || performance.now() > playNodeMessageUntil) return;
    const margin = 12;
    const boxH = 48;
    const y = 38;
    playCtx.save();
    playCtx.fillStyle = isDarkTheme() ? "rgba(18,18,18,0.96)" : "rgba(255,255,255,0.96)";
    playCtx.strokeStyle = canvasInkColor();
    playCtx.lineWidth = 3;
    playCtx.fillRect(margin, y, playCanvas.width - margin * 2, boxH);
    playCtx.strokeRect(margin, y, playCanvas.width - margin * 2, boxH);
    playCtx.fillStyle = canvasInkColor();
    playCtx.font = "900 15px system-ui, sans-serif";
    wrapDialogueText(playCtx, playNodeMessageText, playCanvas.width - margin * 2 - 20).slice(0, 2).forEach((line, index) => playCtx.fillText(line, margin + 10, y + 21 + index * 17));
    playCtx.restore();
    if (!playRunning) requestAnimationFrame(drawPlayScene);
  }
  function drawDialogueOverlay() {
    const dialogue = state.playMode.dialogue;
    if (!playCtx || !dialogue || !isDialogueVisible()) return;
    const line = currentDialogueLine();
    const ui = playUiMod();
    const margin = Math.max(8, Math.round(playCanvas.width * ui.dialogueMargin));
    const boxH = Math.max(72, Math.round(playCanvas.height * ui.dialogueBoxHeight));
    const boxY = playCanvas.height - boxH - margin;
    const portraitSize = ui.dialoguePortrait ? Math.max(44, Math.min(120, boxH - 28)) : 0;
    const textX = margin + (ui.dialoguePortrait ? portraitSize + 28 : 16);
    const textW = playCanvas.width - textX - margin - 16;
    const now = performance.now();
    if (dialogue.typewriter !== false && !playPreferences.reduceMotion && playPreferences.dialogueSpeed!==0) {
      dialogueRevealChars = Math.min(String(line.text || "").length, Math.max(dialogueRevealChars, Math.floor((now - dialogueTypewriterStart) / playPreferences.dialogueSpeed)));
      if (dialogueRevealChars < String(line.text || "").length && !playRunning) requestAnimationFrame(drawPlayScene);
    } else {
      dialogueRevealChars = Infinity;
    }
    const visibleText = String(line.text || "").slice(0, dialogueRevealChars);
    playCtx.save();
    const dialogueBoxColor = ui.dialogueBoxColor || (isDarkTheme() ? "rgba(18,18,18,0.96)" : "rgba(255,255,255,0.96)");
    const dialogueInkColor = ui.dialogueInkColor || (isDarkTheme() ? "#f8f8f8" : "#111");
    playCtx.fillStyle = dialogueBoxColor;
    playCtx.strokeStyle = ui.dialogueBorderColor || dialogueInkColor;
    playCtx.lineWidth = ui.dialogueBorderWidth;
    playCtx.fillRect(margin, boxY, playCanvas.width - margin * 2, boxH);
    playCtx.strokeRect(margin, boxY, playCanvas.width - margin * 2, boxH);
    playCtx.fillStyle = dialogueInkColor;
    playCtx.font = `900 ${ui.dialogueNameSize}px ${ui.dialogueFont}`;
    const activeCharacter = dialogueCharacterById(line.characterId);
    playCtx.fillText(line.speaker || activeCharacter.name || "Character", textX, boxY + 28);
    const portraitMetrics = playObjectMetrics(line.frame ?? activeCharacter.frame, 1);
    playCtx.imageSmoothingEnabled = false;
    if (ui.dialoguePortrait) {
      playCtx.drawImage(portraitMetrics.canvas, portraitMetrics.sx, portraitMetrics.sy, portraitMetrics.sw, portraitMetrics.sh, margin + 12, boxY + 14, portraitSize, portraitSize);
      playCtx.strokeStyle = ui.dialogueBorderColor || dialogueInkColor;
      playCtx.strokeRect(margin + 12, boxY + 14, portraitSize, portraitSize);
    }
    playCtx.fillStyle = dialogueInkColor;
    playCtx.font = `800 ${ui.dialogueTextSize}px ${ui.dialogueFont}`;
    wrapDialogueText(playCtx, visibleText, textW).slice(0, 4).forEach((textLine, index) => {
      playCtx.fillText(textLine, textX, boxY + 56 + index * Math.round(ui.dialogueTextSize * 1.45));
    });
    if (ui.dialogueCounter) {
      playCtx.font = `900 12px ${ui.dialogueFont}`;
      playCtx.fillText(`${dialogue.currentLine + 1}/${dialogue.lines.length}`, playCanvas.width - margin - 44, boxY + boxH - 14);
    }
    playCtx.restore();
  }
  function isPlayVoxelWorld() { return state.playMode.worldType === "voxel3d"; }
  function syncPlayVoxelTurntable() {
    const enabled=playModeScreen&&!playRunning&&!playPreferences.reduceMotion&&isPlayVoxelWorld()&&state.playMode.voxelWorld?.turntable===true;
    if(!enabled){if(voxelWorldTurntableFrame)cancelAnimationFrame(voxelWorldTurntableFrame);voxelWorldTurntableFrame=0;voxelWorldTurntableTime=0;return;}
    if(voxelWorldTurntableFrame)return;
    const frame=now=>{
      voxelWorldTurntableFrame=0;
      if(!playModeScreen||playRunning||playPreferences.reduceMotion||!isPlayVoxelWorld()||!state.playMode.voxelWorld?.turntable){voxelWorldTurntableTime=0;return;}
      const delta=voxelWorldTurntableTime?Math.max(0,Math.min(50,now-voxelWorldTurntableTime)):0;
      voxelWorldTurntableTime=now;
      window.PixelBugPlayVoxelWorld.orbit(state.playMode.voxelWorld,delta*.0005);
      drawPlayScene();voxelWorldTurntableFrame=requestAnimationFrame(frame);
    };
    voxelWorldTurntableFrame=requestAnimationFrame(frame);
  }
  function renderPlayVoxelWorldControls() {
    if (!voxelWorldTypeSelect) return;
    const enabled = isPlayVoxelWorld();
    voxelWorldTypeSelect.value = enabled ? "voxel3d" : "sidescroller";
    if (voxelWorldEditor) voxelWorldEditor.hidden = !enabled;
    if (dialogueInteractBtn) dialogueInteractBtn.disabled = false;
    syncPlayPreferencesHelp();
    if (!enabled) {syncPlayVoxelTurntable();return;}
    const world = state.playMode.voxelWorld;
    if(voxelWorldTurntableBtn){voxelWorldTurntableBtn.textContent=world.turntable?"Turntable: On":"Turntable: Off";voxelWorldTurntableBtn.setAttribute("aria-pressed",String(world.turntable===true));}
    syncPlayVoxelTurntable();
    if (voxelWorldWidthInput) voxelWorldWidthInput.value = String(world.width);
    if (voxelWorldDepthInput) voxelWorldDepthInput.value = String(world.depth);
    if (voxelWorldHeightInput) voxelWorldHeightInput.value = String(world.height);
    if (voxelWorldZoomInput) voxelWorldZoomInput.value = String(world.cellSize);
    if (voxelWorldLayerInput) { voxelWorldLayerInput.max = String(world.height - 1); voxelWorldLayerInput.value = String(Math.min(world.height-1, Number(voxelWorldLayerInput.value)||0)); }
    if (voxelWorldAssetSelect) {
      const selection = voxelWorldAssetSelect.value;
      voxelWorldAssetSelect.replaceChildren();
      const none = new Option("Choose captured voxel asset", "");
      voxelWorldAssetSelect.add(none);
      (state.playMode.voxelAssets || []).forEach(asset => voxelWorldAssetSelect.add(new Option(asset.name, asset.id)));
      voxelWorldAssetSelect.value = (state.playMode.voxelAssets || []).some(asset => asset.id === selection) ? selection : "";
    }
    if (voxelWorldMarkerCharacter) {
      const selected=voxelWorldMarkerCharacter.value;
      voxelWorldMarkerCharacter.replaceChildren(new Option("Choose a character", ""));
      (state.playMode.dialogue?.characters||[]).filter(ch=>ch.role!=="actor").forEach(ch=>voxelWorldMarkerCharacter.add(new Option(ch.name,ch.id)));
      voxelWorldMarkerCharacter.value=selected;
    }
    if (voxelWorldMarkerList) {
      voxelWorldMarkerList.replaceChildren();
      (world.markers||[]).forEach(marker=>{
        const button=document.createElement("button");button.type="button";
        button.textContent=`${marker.kind==="npc"?"NPC":"Touch"}: ${marker.name} (${marker.x}, ${marker.y}, ${marker.z})`;
        button.setAttribute("aria-label",`${marker.kind==="npc"?"Character":"Touch marker"} ${marker.name}, X ${marker.x}, Y ${marker.y}, Z ${marker.z}`);
        button.setAttribute("aria-pressed",String(voxelWorldSelectedCell?.x===marker.x&&voxelWorldSelectedCell?.y===marker.y&&voxelWorldSelectedCell?.z===marker.z));
        button.onclick=()=>{voxelWorldSelectedCell={x:marker.x,y:marker.y,z:marker.z};if(voxelWorldLayerInput)voxelWorldLayerInput.value=String(marker.y);if(voxelWorldMarkerKind)voxelWorldMarkerKind.value=marker.kind;if(voxelWorldMarkerName)voxelWorldMarkerName.value=marker.name;if(voxelWorldMarkerCharacter)voxelWorldMarkerCharacter.value=marker.characterId||"";drawPlayScene();renderPlayVoxelWorldControls();loadVoxelGameplayMarker();Array.from(voxelWorldMarkerList.children).find(item=>item.getAttribute("aria-pressed")==="true")?.focus();};
        voxelWorldMarkerList.appendChild(button);
      });
    }
    if (voxelWorldStatus) voxelWorldStatus.textContent = `${world.width} × ${world.depth} × ${world.height} cells · ${world.blocks.length} solid voxels · ${(world.markers||[]).length} markers · spawn X ${world.start.x.toFixed(1)}, Z ${world.start.z.toFixed(1)} · angle ${Math.round(window.PixelBugPlayVoxelWorld.angle(world)*180/Math.PI)}°${voxelWorldSelectedCell ? ` · selected X ${voxelWorldSelectedCell.x}, Y ${voxelWorldSelectedCell.y}, Z ${voxelWorldSelectedCell.z}` : ""}`;
  }
  function loadVoxelGameplayMarker() {
    const result=window.PixelBugPlayVoxelMarkerInspector.load(state.playMode,voxelWorldSelectedCell,
      playMarkerFields,window.PixelBugPlayComponentEditor,window.PixelBugPlayVoxelWorld);
    if (!result.ok) {setStatus(result.message);return false;}
    if(playMarkerStatus)playMarkerStatus.textContent=result.message;
    return true;
  }
  function applyVoxelGameplayMarker() {
    if(playRunning)return setStatus("Stop Play Mode before editing voxel markers.");
    const probe=window.PixelBugPlayVoxelMarkerInspector.chosen(state.playMode,voxelWorldSelectedCell,window.PixelBugPlayVoxelWorld);
    if(!probe?.componentKind)return setStatus("Select a generated voxel gameplay marker first.");
    pushHistory();
    const result=window.PixelBugPlayVoxelMarkerInspector.apply(state.playMode,voxelWorldSelectedCell,
      playMarkerFields,window.PixelBugPlayComponentEditor,window.PixelBugPlayVoxelWorld,window.PixelBugPlayGameplayComponents);
    if(!result.ok)return setStatus(result.message);
    window.PixelBugPlayVoxelWorld.invalidateWorldCache(state.playMode.voxelWorld);
    captureActivePlayScene();renderPlayVoxelWorldControls();window.PixelBugNodeEditor?.render?.();
    drawPlayScene();saveLocal();
    if(playMarkerStatus)playMarkerStatus.textContent=result.message;
    setStatus(result.message);
  }
  function drawPlayVoxelWorldScene() {
    const api = window.PixelBugPlayVoxelWorld;
    const world = state.playMode.voxelWorld;
    if (!world) return;
    if (!voxelWorldActor) voxelWorldActor = api.initialActor(world);
    const selection = window.PixelBugPlayRuntimeCore.frameSelection({ vx: voxelWorldActor.moving ? 1 : 0,
      vy: -voxelWorldActor.vy, grounded: voxelWorldActor.grounded, direction:voxelWorldActor.direction,
      facing:voxelWorldActor.facing }, state.playMode, playTick);
    const frame = selection.frame;
    const sprite = playSpriteSource(frame, true).bounds ? { ...playSpriteMetrics(frame, playScale(), true), flip:selection.flip } : null;
    const voxelSprite = window.PixelBugPlayVoxelAssets.actorVolume(state.playMode.voxelAssets, state.playMode, voxelWorldActor, playRunning ? playTick : 0);
    api.draw(playCtx, world, voxelWorldActor, voxelSprite || sprite, { follow: playRunning, background: "#aacbcc", tick: playTick, hover: playRunning ? null : voxelWorldHoverCell });
    drawDialogueOverlay();
    drawPlayNodeMessage();
    playCtx.fillStyle = "#223a36";
    playCtx.font = "900 13px system-ui, sans-serif";
    playCtx.fillText(playRunning ? "VOXEL WORLD · PLAY" : "VOXEL WORLD · EDIT", 12, 22);
  }
  function paintPlayVoxelWorld(event, drag = false) {
    if (!isPlayVoxelWorld() || playRunning) return;
    const world = state.playMode.voxelWorld;
    const point = playCanvasPoint(event);
    const layer = Math.min(world.height-1,Math.max(0,Number(voxelWorldLayerInput?.value)||0));
    const cell = window.PixelBugPlayVoxelWorld.pick(world, point.x, point.y, playCanvas.width, playCanvas.height, layer);
    if (!cell) return;
    voxelWorldSelectedCell = cell;
    const stamp = `${cell.x}:${cell.y}:${cell.z}:${event.shiftKey ? "erase" : voxelWorldToolSelect?.value}`;
    if (drag && stamp === voxelWorldLastCell) return;
    voxelWorldLastCell = stamp;
    const removing = event.shiftKey || voxelWorldToolSelect?.value === "erase";
    const existing = world.blocks.find(block => block.x === cell.x && block.y === cell.y && block.z === cell.z);
    if (voxelWorldToolSelect?.value === "eyedrop" && !event.shiftKey) {
      if (existing && voxelWorldColorInput) voxelWorldColorInput.value = existing.color;
      return;
    }
    if (removing ? !existing : existing?.color === voxelWorldColorInput?.value) return;
    pushHistory();
    if (!window.PixelBugPlayVoxelWorld.setBlock(world,cell.x,cell.y,cell.z,removing ? null : (voxelWorldColorInput?.value || "#7ba48c"))) return;
    captureActivePlayScene();
    renderPlayVoxelWorldControls();
    drawPlayScene();
    saveLocal();
  }
  function wirePlayVoxelWorldControls() {
    if (!voxelWorldTypeSelect) return;
    document.getElementById("play-build-voxel-world")?.addEventListener("click", () => {
      if (playRunning) { setStatus("Stop the game before editing a voxel world."); return; }
      if (state.playMode.worldType !== "voxel3d") {
        addPlayScene(false);
        voxelWorldTypeSelect.value = "voxel3d";
        voxelWorldTypeSelect.dispatchEvent(new Event("change", { bubbles: true }));
      }
      document.getElementById("play-workspace-close-btn")?.click();
      if (voxelWorldEditor) voxelWorldEditor.open = true;
      voxelWorldTypeSelect.focus();
      document.getElementById("play-world-editor")?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
      setStatus("New 3D scene ready. Your 2D scene is preserved; paint blocks, add markers, then connect both worlds in Game Rules.");
    });
    voxelWorldTypeSelect.addEventListener("change", () => {
      if (playRunning) return;
      pushHistory();
      state.playMode.worldType = voxelWorldTypeSelect.value === "voxel3d" ? "voxel3d" : "sidescroller";
      if (state.playMode.worldType === "voxel3d" && !state.playMode.voxelWorld) state.playMode.voxelWorld = window.PixelBugPlayVoxelWorld.demo();
      normalizeProject();
      voxelWorldSelectedCell = null;
      voxelWorldHoverCell = null;
      resetPlayActor(false);
      captureActivePlayScene();
      renderPlayVoxelWorldControls();
      if (voxelWorldEditor) voxelWorldEditor.open = isPlayVoxelWorld();
      saveLocal();
      setStatus(state.playMode.worldType === "voxel3d" ? "Voxel World enabled. Click to place blocks; run to explore with your Base sprite." : "Side-scroller mode restored.");
    });
    const mutate = action => {
      if (playRunning || !isPlayVoxelWorld()) return;
      pushHistory();
      action(state.playMode.voxelWorld);
      state.playMode.voxelWorld = window.PixelBugPlayVoxelWorld.normalize(state.playMode.voxelWorld);
      captureActivePlayScene();
      renderPlayVoxelWorldControls();
      drawPlayScene();
      saveLocal();
    };
    [[voxelWorldWidthInput,"width"],[voxelWorldDepthInput,"depth"],[voxelWorldHeightInput,"height"],[voxelWorldZoomInput,"cellSize"]].forEach(([input,field]) => {
      input?.addEventListener("change", () => mutate(w => {
        w[field] = Number(input.value);
        if (field !== "cellSize") {
          voxelWorldActor = null;
          voxelWorldSelectedCell = null;
          voxelWorldHoverCell = null;
        }
      }));
    });
    voxelWorldLayerInput?.addEventListener("change", () => { voxelWorldHoverCell = null; drawPlayScene(); });
    voxelWorldRotateLeftBtn?.addEventListener("click", () => mutate(w => window.PixelBugPlayVoxelWorld.orbit(w,-Math.PI/6)));
    voxelWorldRotateRightBtn?.addEventListener("click", () => mutate(w => window.PixelBugPlayVoxelWorld.orbit(w,Math.PI/6)));
    voxelWorldCameraResetBtn?.addEventListener("click", () => mutate(w => {w.cameraAngle=0;w.cameraTilt=.5;w.yaw=0;}));
    voxelWorldTurntableBtn?.addEventListener("click", () => mutate(w => {w.turntable=!w.turntable;}));
    voxelWorldMarkerAddBtn?.addEventListener("click", () => {
      if (!voxelWorldSelectedCell) return setStatus("Select a world cell before placing a marker.");
      const world = state.playMode.voxelWorld;
      const details = { kind: voxelWorldMarkerKind?.value, name: voxelWorldMarkerName?.value,
        characterId: voxelWorldMarkerCharacter?.value };
      const probe = window.PixelBugPlayVoxelEditor.validCell(world, voxelWorldSelectedCell);
      if (!probe) return setStatus("Select a valid world cell.");
      if (details.kind === "npc" && !details.characterId) return setStatus("Choose an NPC from Character Manager first.");
      mutate(w => {
        const result = window.PixelBugPlayVoxelEditor.addMarker(w, voxelWorldSelectedCell, details);
        if (result.error) return setStatus(result.error);
        setStatus(`${result.marker.kind === "npc" ? "NPC" : "Touch trigger"} ${result.marker.id} added. Configure its rule in the Rules workspace.`);
      });
    });
    playMarkerLoadBtn?.addEventListener("click",loadVoxelGameplayMarker);
    playMarkerApplyBtn?.addEventListener("click",applyVoxelGameplayMarker);
    voxelWorldMarkerRemoveBtn?.addEventListener("click", () => {
      if (!voxelWorldSelectedCell) return setStatus("Select a cell containing a marker.");
      mutate(world => window.PixelBugPlayVoxelEditor.removeMarker(world, voxelWorldSelectedCell));
    });
    voxelWorldDemoBtn?.addEventListener("click", () => mutate(() => { state.playMode.voxelWorld = window.PixelBugPlayVoxelWorld.demo(); voxelWorldActor = null; resetPlayActor(false); }));
    voxelWorldLandscapeGenerateBtn?.addEventListener("click", () => mutate(world => {
      const generated = window.PixelBugPlayVoxelLandscapes.generate({
        preset: voxelWorldLandscapeSelect?.value, seed: voxelWorldLandscapeSeedInput?.value,
        width: world.width, depth: world.depth, height: world.height, cellSize: world.cellSize
      });
      generated.cameraAngle = world.cameraAngle;
      generated.cameraTilt = world.cameraTilt;
      state.playMode.voxelWorld = generated;
      voxelWorldSelectedCell = null; voxelWorldHoverCell = null; voxelWorldActor = null;
      resetPlayActor(false);
      setStatus(`Generated ${voxelWorldLandscapeSelect?.selectedOptions?.[0]?.textContent || "voxel"} landscape (${generated.blocks.length} blocks). Undo restores the previous terrain.`);
    }));
    voxelWorldClearBtn?.addEventListener("click", () => mutate(w => { w.blocks=[]; voxelWorldActor = null; resetPlayActor(false); }));
    voxelWorldSetSpawnBtn?.addEventListener("click", () => {
      if (!voxelWorldSelectedCell) { setStatus("Click a world cell to choose the new player start location."); return; }
      mutate(world => {
        const spawn = window.PixelBugPlayVoxelEditor.setSpawn(world, voxelWorldSelectedCell);
        if (!spawn) return setStatus("Select a valid world cell.");
        voxelWorldActor = window.PixelBugPlayVoxelWorld.initialActor(world);
        setStatus(`Player start set at X ${voxelWorldSelectedCell.x}, Y ${spawn.y}, Z ${voxelWorldSelectedCell.z}.`);
      });
    });
    voxelWorldStampBtn?.addEventListener("click", () => {
      const asset = (state.playMode.voxelAssets || []).find(item => item.id === voxelWorldAssetSelect?.value);
      if (!asset) { setStatus("Capture a model under Voxel Assets, then select it here."); return; }
      const w = state.playMode.voxelWorld;
      const x = Math.max(0,Math.min(w.width-1,Math.floor(voxelWorldSelectedCell?.x ?? voxelWorldActor?.x ?? w.width/2)));
      const z = Math.max(0,Math.min(w.depth-1,Math.floor(voxelWorldSelectedCell?.z ?? voxelWorldActor?.z ?? w.depth/2)));
      mutate(world => {
        const count = window.PixelBugPlayVoxelWorld.stampAsset(world,asset,x,z);
        setStatus(`Stamped ${count} voxel cells from ${asset.name} at X ${x}, Z ${z}.`);
      });
    });
  }
  function drawPlayScene() {
    if (!playCtx) return;
    syncPlayCanvasSize();
    if (state.playMode.worldType === "voxel3d") { drawPlayVoxelWorldScene(); return; }
    const ground = Math.max(32, Math.min(Number(state.playMode.groundY) || playCanvas.height - 48, playCanvas.height - 8));
    const actorScale = playScale();
    playCtx.imageSmoothingEnabled = false;
    playCtx.globalAlpha = 1;
    playCtx.setTransform(1, 0, 0, 1, 0, 0);
    playCtx.fillStyle = canvasBackgroundColor();
    playCtx.fillRect(0, 0, playCanvas.width, playCanvas.height);
    updatePlayCamera();
    drawDefaultSky(ground);
    const drewLegacyBackground = drawPlayBackground();
    const voxelBackground = window.PixelBugPlayVoxelAssets.findAsset(state.playMode.voxelAssets, { voxelAssetId: state.playMode.voxelBackgroundAssetId });
    const backdropCanvas = voxelBackground && window.PixelBugPlayVoxelAssets.getCanvas(voxelBackground, state.playMode.voxelBackgroundYaw, document, "", "background");
    const drewVoxelBackground = backdropCanvas && window.PixelBugPlayVoxelAssets.drawBackdrop(playCtx, backdropCanvas, playCanvas.width, playCanvas.height, state.playMode.backgroundScale, playCameraX);
    const drewBackgroundLayers = drawPlayVisualLayers("background");
    const hasBackground = drewLegacyBackground || drewVoxelBackground || drewBackgroundLayers;
    if (!hasBackground || state.playMode.showGridOverlay !== false) drawPlayGrid(ground);
    const drawObjectsAtDepth = front => state.playMode.props.forEach((prop, index) => {
      if ((prop.voxelInFront === true) !== front || (playRunning && playComponentCollected(prop))) return;
      const propScale = Math.max(1, Math.min(Number(prop.scale) || actorScale, 16));
      const voxelMetrics = playVoxelPropMetrics(prop);
      const propMetrics = voxelMetrics || playObjectMetrics(Number(prop.frame) || 0, propScale);
      const propW = propMetrics.w;
      const propH = propMetrics.h;
      const position = window.PixelBugPlayComponentMotion.position(prop, playRunning ? playTick : 0, playWorldWidth(),
      playRunning ? { actorX:playActor.x + playActorMetrics().w / 2, actorY:playActor.y,
        ...playComponentNavigationContext(prop) } : {});
      const px = screenX(position.x);
      if (px + propW < -8 || px > playCanvas.width + 8) return;
      const open = playPropOpen(prop);
      playCtx.globalAlpha = open ? 0.28 : 1;
      const animatedFrame = window.PixelBugPlayComponentMotion.frame(prop, playRunning ? playTick : 0);
      const drawMetrics = voxelMetrics || (animatedFrame === prop.frame ? propMetrics : playObjectMetrics(animatedFrame, propScale));
      window.PixelBugPlayScenePresenter.frame(playCtx, drawMetrics, px, Math.round(position.y), propW, propH, position.facing);
      playCtx.globalAlpha = 1;
      playCtx.strokeStyle = index === selectedPlayProp ? canvasInkColor() : prop.solid === false || open ? "#aaa" : canvasMutedColor();
      playCtx.lineWidth = index === selectedPlayProp ? 4 : 2;
      playCtx.setLineDash(prop.solid === false || open ? [6, 4] : []);
      playCtx.strokeRect(px, Math.round(position.y), propW, propH);
      playCtx.setLineDash([]);
      if (open || prop.solid !== false) {
        playCtx.fillStyle = canvasInkColor();
        playCtx.font = "900 10px system-ui, sans-serif";
        playCtx.fillText(open ? "OPEN" : "SOLID", px + 4, Math.round(position.y) + 12);
      }
      const triggerName = prop.nodeTriggerId || `prop-${index + 1}`;
      const boundCount = nodeTriggerCount(triggerName);
      if (boundCount) {
        const badgeText = `NODE ${triggerName}`;
        playCtx.font = "900 10px system-ui, sans-serif";
        const bw = Math.ceil(playCtx.measureText(badgeText).width) + 10;
        const by = Math.max(2, Math.round(position.y) - 18);
        playCtx.fillStyle = canvasBackgroundColor();
        playCtx.fillRect(px, by, bw, 15);
        playCtx.strokeStyle = canvasInkColor();
        playCtx.lineWidth = 2;
        playCtx.strokeRect(px, by, bw, 15);
        playCtx.fillStyle = canvasInkColor();
        playCtx.fillText(badgeText, px + 5, by + 11);
      }
    });
    drawObjectsAtDepth(false);
    drawDialogueCharacters();
    const actorFrame = currentActorFrameIndex();
    const poseField = !playActor.grounded ? "voxelJumpPoseId" : Math.abs(playActor.vx) > 0.08 ? "voxelWalkPoseId" : "voxelIdlePoseId";
    const actorMetrics = playActorMetrics(actorFrame, poseField);
    const baseMetrics = playActorMetrics();
    playCtx.globalAlpha = 1;
    const actorSelection = window.PixelBugPlayRuntimeCore.frameSelection(playActor, state.playMode, playTick);
    window.PixelBugPlayScenePresenter.actor(playCtx, actorMetrics, baseMetrics, screenX(playActor.x), playActor.y, actorSelection.flip ? -1 : 1);
    drawObjectsAtDepth(true);
    drawPlayVisualLayers("foreground");
    drawPlayVisualLayers("overlay");
    drawDialogueOverlay();
    drawPlayNodeMessage();
    playCtx.fillStyle = canvasInkColor();
    playCtx.font = "900 14px system-ui, sans-serif";
    playCtx.fillText(playRunning ? `PLAY  ${Math.round(playCameraX)}px` : "SCENE MOCKUP", 12, 22);
  }

  return {
    playWorldWidth, clampPlayCamera, updatePlayCamera, screenX, worldX, currentDialogueLine,
    dialogueCharacterById, selectedDialogueLineCharacter, applyDialogueCharacterToCurrentLine,
    interactionDialogueCharacters, interactionCharacterOptions, standaloneDialogueCharacters,
    closeRuntimeDialogue, resetDialogueTypewriter, hidePlayNodeMessageBox, syncPlayNodeMessageBox,
    isPlayVoxelWorld, syncPlayVoxelTurntable, renderPlayVoxelWorldControls, paintPlayVoxelWorld,
    wirePlayVoxelWorldControls, drawPlayScene
  };
})();
