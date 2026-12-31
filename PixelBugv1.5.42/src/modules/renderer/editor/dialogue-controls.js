const {
  applyDialoguePortraitFrameToCurrentLine, saveDialogueEdits, selectDialogueLine, addDialogueLine,
  splitDialogueLineAtCursor, deleteDialogueLine, activeInteractionCharacter, runCharacterInteraction,
  advanceDialogueRuntime, beginPlayRuntime, restorePlayAuthoringMode
} = (() => {
  // Dialogue helpers
  function shiftDialogueReferences(startIndex, amount) {
    const dialogue = state.playMode?.dialogue;
    if (!dialogue || !Number.isFinite(Number(amount)) || !amount) return;
    const start = Math.max(0, Number(startIndex) || 0);
    dialogue.characters.forEach(character => {
      if (character.role !== "actor" && Number(character.startLine) >= start) character.startLine = Number(character.startLine) + amount;
    });
    (state.playMode?.nodeEditor?.nodes || []).forEach(node => {
      if (node?.type === "actionDialogue" && Number(node.data?.line) >= start) node.data.line = Number(node.data.line) + amount;
      if (node?.type === "actionMessage" && Number(node.data?.textLine) >= start) node.data.textLine = Number(node.data.textLine) + amount;
    });
    dialogue.lines.forEach(line => {
      if (Number(line.nextLine) >= start) line.nextLine = Number(line.nextLine) + amount;
    });
  }
  function remapDialogueDeletion(removeIndex, removedNext, newLength) {
    const dialogue = state.playMode?.dialogue;
    if (!dialogue || newLength < 1) return;
    const removed = Math.max(0, Number(removeIndex) || 0);
    const rawReplacement = Number(removedNext);
    const replacement = Number.isFinite(rawReplacement) && rawReplacement >= 0 && rawReplacement !== removed
      ? rawReplacement > removed ? rawReplacement - 1 : rawReplacement
      : -1;
    function mapIndex(value, allowEnd) {
      const index = Number(value);
      if (!Number.isFinite(index) || index < 0) return allowEnd ? -1 : 0;
      if (index < removed) return Math.min(index, newLength - 1);
      if (index > removed) return Math.min(index - 1, newLength - 1);
      if (replacement >= 0) return Math.min(replacement, newLength - 1);
      return allowEnd ? -1 : Math.min(removed, newLength - 1);
    }
    dialogue.characters.forEach(character => {
      if (character.role !== "actor") character.startLine = mapIndex(character.startLine, false);
    });
    (state.playMode?.nodeEditor?.nodes || []).forEach(node => {
      if (node?.type === "actionDialogue") node.data.line = mapIndex(node.data?.line, false);
      if (node?.type === "actionMessage" && Number(node.data?.textLine) >= 0) node.data.textLine = mapIndex(node.data.textLine, false);
    });
    dialogue.lines.forEach(line => { line.nextLine = mapIndex(line.nextLine, true); });
  }
  function normalizeDialogueTextParts(text) {
    return String(text ?? "").replace(/\r\n/g, "\n").split("\n");
  }
  function makeDialogueLineForCharacter(character, text = "") {
    return { characterId: character.id, speaker: character.name, text: String(text || "").slice(0, 260), frame: Math.max(0, Math.min(Number(character.frame) || 0, state.frames.length - 1)), nextLine: -1 };
  }
  function applyDialoguePortraitFrameToCurrentLine() {
    if (!dialogueFrameSelect || !state.playMode?.dialogue) return;
    const dialogue = state.playMode.dialogue;
    const lineIndex = Math.max(0, Math.min(Number(dialogue.currentLine) || 0, dialogue.lines.length - 1));
    const line = dialogue.lines[lineIndex];
    if (!line) return;
    const frame = Math.max(0, Math.min(Number(dialogueFrameSelect.value) || 0, state.frames.length - 1));
    line.frame = frame;
    resetDialogueTypewriter();
    renderDialogueNodeTree();
    drawPlayScene();
    saveLocal();
  }
  function saveDialogueEdits(options = {}) {
    if (!dialogueSpeakerInput || !state.playMode?.dialogue) return;
    const dialogue = state.playMode.dialogue;
    const lineIndex = Math.max(0, Math.min(Number(dialogue.currentLine) || 0, dialogue.lines.length - 1));
    const line = dialogue.lines[lineIndex] || dialogue.lines[0];
    const selectedCharacter = selectedDialogueLineCharacter(line);
    const speaker = String(dialogueSpeakerInput.value || selectedCharacter.name || "Character").slice(0, 32);
    const rawText = String(dialogueTextInput?.value ?? dialogueDraftText ?? "");
    dialogueDraftText = rawText;
    const parts = options.splitMultiline ? normalizeDialogueTextParts(rawText) : [rawText];
    line.characterId = selectedCharacter.id;
    line.speaker = speaker;
    line.text = String(parts.shift() ?? "").slice(0, 260);
    line.frame = Math.max(0, Math.min(Number(dialogueFrameSelect?.value ?? selectedCharacter.frame) || 0, state.frames.length - 1));
    if (dialogueNextLineSelect) line.nextLine = Math.max(-1, Math.min(Number(dialogueNextLineSelect.value) || 0, dialogue.lines.length - 1));
    if (parts.length) {
      const insertIndex = lineIndex + 1;
      shiftDialogueReferences(insertIndex, parts.length);
      const previousNext = Number(line.nextLine);
      const createdLines = parts.map((text, offset) => ({
        ...makeDialogueLineForCharacter(selectedCharacter, text),
        speaker,
        frame: line.frame,
        nextLine: offset < parts.length - 1 ? insertIndex + offset + 1 : previousNext
      }));
      line.nextLine = insertIndex;
      dialogue.lines.splice(insertIndex, 0, ...createdLines);
    }
    state.playMode.dialogue.enabled = dialogueEnabledInput ? dialogueEnabledInput.checked : dialogue.enabled !== false;
    if (options.render !== false) {
      saveLocal();
      drawPlayScene();
    }
  }
  function selectDialogueLine(index) {
    saveDialogueEdits();
    state.playMode.dialogue.currentLine = Math.max(0, Math.min(Number(index) || 0, state.playMode.dialogue.lines.length - 1));
    resetDialogueTypewriter();
    renderDialogueControls();
    drawPlayScene();
    saveLocal();
  }
  function addDialogueLine(duplicate = false) {
    if (!state.playMode?.dialogue) return;
    pushHistory();
    const dialogue = state.playMode.dialogue;
    const lineIndex = Math.max(0, Math.min(Number(dialogue.currentLine) || 0, dialogue.lines.length - 1));
    const selectedCharacter = selectedDialogueLineCharacter(dialogue.lines[lineIndex]) || dialogue.characters[selectedDialogueCharacter] || dialogue.characters[0];
    const typedText = String(dialogueAddClickText ?? dialogueTextInput?.value ?? dialogueDraftText ?? "").slice(0, 260);
    dialogueAddClickText = null;
    const speaker = String(dialogueSpeakerInput?.value || selectedCharacter.name || "Character").slice(0, 32);
    const frame = Math.max(0, Math.min(Number(dialogueFrameSelect?.value ?? selectedCharacter.frame) || 0, state.frames.length - 1));
    const currentLine = dialogue.lines[lineIndex] || makeDialogueLineForCharacter(selectedCharacter, "");
    currentLine.characterId = selectedCharacter.id;
    currentLine.speaker = speaker;
    currentLine.text = typedText;
    currentLine.frame = frame;
    dialogue.lines[lineIndex] = currentLine;
    const insertIndex = lineIndex + 1;
    shiftDialogueReferences(insertIndex, 1);
    const previousNext = Number(currentLine.nextLine);
    const source = duplicate ? clone(currentLine) : { ...makeDialogueLineForCharacter(selectedCharacter, typedText), speaker, frame };
    source.nextLine = previousNext;
    currentLine.nextLine = insertIndex;
    dialogue.lines.splice(insertIndex, 0, source);
    dialogue.currentLine = insertIndex;
    dialogueDraftText = typedText;
    normalizeProject();
    resetDialogueTypewriter();
    renderDialogueControls();
    renderDialogueCharacters();
    drawPlayScene();
    saveLocal();
    window.PixelBugNodeEditor?.render?.();
    setStatus("Dialogue line added with the typed text.");
  }
  // Dialogue split
  function splitDialogueLineAtCursor() {
    if (!dialogueTextInput || !state.playMode?.dialogue) return;
    pushHistory();
    const dialogue = state.playMode.dialogue;
    const selectedCharacter = selectedDialogueLineCharacter(currentDialogueLine());
    const start = dialogueTextInput.selectionStart ?? dialogueTextInput.value.length;
    const end = dialogueTextInput.selectionEnd ?? start;
    const before = dialogueTextInput.value.slice(0, start);
    const after = dialogueTextInput.value.slice(end);
    dialogueTextInput.value = before;
    saveDialogueEdits({ render: false });
    const line = currentDialogueLine();
    const insertIndex = dialogue.currentLine + 1;
    shiftDialogueReferences(insertIndex, 1);
    const previousNext = Number(line.nextLine);
    const nextLine = { ...makeDialogueLineForCharacter(selectedCharacter, after), speaker: line.speaker, frame: line.frame, nextLine: previousNext };
    line.nextLine = insertIndex;
    dialogue.lines.splice(insertIndex, 0, nextLine);
    dialogue.currentLine = insertIndex;
    resetDialogueTypewriter();
    renderDialogueControls();
    drawPlayScene();
    saveLocal();
    window.PixelBugNodeEditor?.render?.();
  }
  function deleteDialogueLine() {
    pushHistory();
    const dialogue = state.playMode.dialogue;
    if (dialogue.lines.length <= 1) {
      const actor = dialogue.characters.find(character => character.role === "actor") || dialogue.characters[0];
      dialogue.lines = [makeDialogueLineForCharacter(actor, "")];
      dialogue.characters.forEach(character => { character.startLine = 0; });
      (state.playMode?.nodeEditor?.nodes || []).forEach(node => {
        if (node?.type === "actionDialogue") node.data.line = 0;
        if (node?.type === "actionMessage" && Number(node.data?.textLine) >= 0) node.data.textLine = 0;
      });
      dialogue.currentLine = 0;
    } else {
      const removeIndex = Math.max(0, Math.min(Number(dialogue.currentLine) || 0, dialogue.lines.length - 1));
      const removedLine = dialogue.lines[removeIndex];
      dialogue.lines.splice(removeIndex, 1);
      remapDialogueDeletion(removeIndex, removedLine?.nextLine, dialogue.lines.length);
      dialogue.currentLine = Math.min(removeIndex, dialogue.lines.length - 1);
    }
    resetDialogueTypewriter();
    renderDialogueControls();
    renderDialogueCharacters();
    drawPlayScene();
    saveLocal();
    window.PixelBugNodeEditor?.render?.();
  }
  function activeInteractionCharacter() {
    normalizeProject();
    const characters = interactionDialogueCharacters();
    if (!characters.length) { setStatus("Add an NPC in Character Manager, then assign its interaction start line."); return null; }
    if(state.playMode.worldType==="voxel3d") {
      const marker=window.PixelBugPlayVoxelWorld.markerNear(state.playMode.voxelWorld,voxelWorldActor,"npc");
      const character=characters.find(item=>item.id===marker?.characterId);
      if(character)return character;
      setStatus("Move near an NPC marker, then press E / Interact.");return null;
    }
    const actorBox = playActorRect();
    const reach = Math.max(28, actorBox.w);
    const interactionBox = { x: actorBox.x - reach, y: actorBox.y - reach / 2, w: actorBox.w + reach * 2, h: actorBox.h + reach };
    let bestProp = null;
    let bestPropDistance = Infinity;
    state.playMode.props.forEach(prop => {
      if (!prop.dialogueCharacterId) return;
      const character = characters.find(item => item.id === prop.dialogueCharacterId);
      if (!character) return;
      const rect = playPropRect(prop);
      if (!rectsOverlap(interactionBox, rect)) return;
      const distance = Math.abs((rect.x + rect.w / 2) - (actorBox.x + actorBox.w / 2));
      if (distance < bestPropDistance) { bestProp = character; bestPropDistance = distance; }
    });
    if (bestProp) return bestProp;
    const actorCenter = playActor.x + actorBox.w / 2;
    const slots = { left: 0.24, center: 0.5, right: 0.76 };
    let best = null;
    let bestDistance = Infinity;
    standaloneDialogueCharacters().forEach(character => {
      const worldX = playWorldWidth() * (slots[character.position] || 0.5);
      const distance = Math.abs(worldX - actorCenter);
      if (distance < bestDistance) { best = character; bestDistance = distance; }
    });
    if (best && bestDistance <= Math.max(96, playCanvas.width * 0.2)) return best;
    setStatus("Move near an assigned NPC or object, then press E / Interact.");
    return null;
  }
  function startInteractionDialogue(character = activeInteractionCharacter()) {
    if (!character) return false;
    playDialogueCompleteCallback = null;
    playDialogueActive = true;
    activeDialogueSourceId = character.id;
    state.playMode.dialogue.enabled = true;
    state.playMode.dialogue.currentLine = Math.max(0, Math.min(Number(character.startLine) || 0, state.playMode.dialogue.lines.length - 1));
    resetDialogueTypewriter();
    renderDialogueControls();
    drawPlayScene();
    setStatus(`Started dialogue with ${character.name}.`);
    return true;
  }
  function runCharacterInteraction(character = activeInteractionCharacter()) {
    if (!character) return false;
    const handled = Number(window.PixelBugNodeEditor?.runEvent?.("characterInteract", { id: character.id, name: character.name, startLine: character.startLine, sceneId: state.playMode.activeSceneId }) || 0);
    if (handled > 0) {
      setStatus(`Ran interaction rule for ${character.name}.`);
      return true;
    }
    return startInteractionDialogue(character);
  }
  function advanceDialogueRuntime() {
    const dialogue = state.playMode.dialogue;
    const line = currentDialogueLine();
    const textLength = String(line.text || "").length;
    if (dialogue.typewriter !== false && !playPreferences.reduceMotion && playPreferences.dialogueSpeed!==0 && dialogueRevealChars < textLength) {
      dialogueRevealChars = textLength;
      drawPlayScene();
      return;
    }
    const nextLine = Number(line.nextLine);
    if (Number.isFinite(nextLine) && nextLine >= 0 && nextLine < dialogue.lines.length) selectDialogueLine(nextLine);
    else closeRuntimeDialogue("Dialogue finished.");
  }
  function beginPlayRuntime() {
    if (playAuthoringBoundary.active) return;
    captureActivePlayScene();
    const next = playAuthoringBoundary.enter(state.playMode, { selectedPlayProp, selectedPlayLayer, selectedDialogueCharacter });
    if (next) { state.playMode = next; normalizeProject(); }
  }
  function restorePlayAuthoringMode() {
    const restored = playAuthoringBoundary.exit();
    if (!restored) return;
    state.playMode = restored.mode;
    selectedPlayProp = restored.selection.selectedPlayProp ?? -1;
    selectedPlayLayer = restored.selection.selectedPlayLayer ?? 0;
    selectedDialogueCharacter = restored.selection.selectedDialogueCharacter ?? 0;
    normalizeProject();
    resetPlayActor(false);
    renderPlayPanel();
  }

  return {
    applyDialoguePortraitFrameToCurrentLine, saveDialogueEdits, selectDialogueLine, addDialogueLine,
    splitDialogueLineAtCursor, deleteDialogueLine, activeInteractionCharacter, runCharacterInteraction,
    advanceDialogueRuntime, beginPlayRuntime, restorePlayAuthoringMode
  };
})();
