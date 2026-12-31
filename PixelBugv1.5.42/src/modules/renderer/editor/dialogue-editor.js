const {
  frameOptions, renderDialogueCharacters, saveCharacterEdits, addDialogueCharacter, deleteDialogueCharacter,
  renderDialogueControls, renderDialogueNodeTree, textEventOptions, textEventMessage, previewCurrentTextEvent,
  createNodeFromCurrentTextEvent, attachCurrentTextEventToNode
} = (() => {
  function frameOptions(select, selected = 0) {
    if (!select) return;
    select.innerHTML = "";
    state.frames.forEach((_, index) => {
      const option = document.createElement("option");
      option.value = String(index);
      option.textContent = `Frame ${index + 1}`;
      select.appendChild(option);
    });
    select.value = String(Math.max(0, Math.min(Number(selected) || 0, state.frames.length - 1)));
  }
  function renderDialogueCharacters() {
    if (!characterList) return;
    normalizeProject();
    const characters = state.playMode.dialogue.characters;
    characterList.innerHTML = "";
    characters.forEach((character, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `list-item ${index === selectedDialogueCharacter ? "active" : ""}`;
      button.setAttribute("aria-pressed", String(index === selectedDialogueCharacter));
      button.setAttribute("aria-label", `${character.name || "Character"}, ${character.role === "actor" ? "player actor" : `NPC at ${character.position || "left"}`}, frame ${(Number(character.frame) || 0) + 1}`);
      button.textContent = character.role === "actor" ? `${character.name} · actor` : `${character.name} · NPC · ${character.position}`;
      button.onclick = () => { saveCharacterEdits(); selectedDialogueCharacter = index; renderDialogueCharacters(); drawPlayScene(); };
      characterList.appendChild(button);
    });
    const character = characters[selectedDialogueCharacter] || characters[0];
    if (!character) return;
    if (characterNameInput) characterNameInput.value = character.name || "Character";
    frameOptions(characterFrameSelect, character.frame);
    if (characterPositionSelect) {
      characterPositionSelect.value = character.position || "left";
      characterPositionSelect.disabled = character.role === "actor";
    }
    if (characterScaleInput) {
      characterScaleInput.value = String(character.scale || 3);
      characterScaleInput.disabled = character.role === "actor";
    }
    if (characterFlipInput) {
      characterFlipInput.checked = character.flip === true;
      characterFlipInput.disabled = character.role === "actor";
    }
    if (characterNodeBtn) {
      const count = character.role === "actor" ? 0 : characterInteractionNodeCount(character.id);
      characterNodeBtn.disabled = character.role === "actor";
      characterNodeBtn.textContent = count ? "Open Interaction Rule" : "Make Interaction Rule";
      characterNodeBtn.setAttribute("aria-label", character.role === "actor" ? "The player actor cannot have an interaction rule" : `${count ? "Open" : "Create"} interaction rule for ${character.name}`);
    }
    if (characterStartLineSelect) {
      characterStartLineSelect.innerHTML = "";
      state.playMode.dialogue.lines.forEach((line, index) => {
        const option = document.createElement("option");
        option.value = String(index);
        const speaker = line.speaker || dialogueCharacterById(line.characterId).name || "Line";
        option.textContent = `${index + 1}: ${speaker}`;
        characterStartLineSelect.appendChild(option);
      });
      characterStartLineSelect.value = String(Math.max(0, Math.min(Number(character.startLine) || 0, state.playMode.dialogue.lines.length - 1)));
      characterStartLineSelect.disabled = character.role === "actor";
    }
  }
  function saveCharacterEdits() {
    if (!characterNameInput || !state.playMode?.dialogue?.characters?.length) return;
    const character = state.playMode.dialogue.characters[selectedDialogueCharacter] || state.playMode.dialogue.characters[0];
    const oldName = character.name;
    character.name = String(characterNameInput.value || "Character").slice(0, 32);
    character.frame = Math.max(0, Math.min(Number(characterFrameSelect?.value) || 0, state.frames.length - 1));
    if (character.role !== "actor") {
      character.position = ["left", "center", "right"].includes(characterPositionSelect?.value) ? characterPositionSelect.value : "left";
      character.scale = Math.max(1, Math.min(Number(characterScaleInput?.value) || 3, 16));
      character.flip = characterFlipInput?.checked === true;
      character.visible = true;
    }
    state.playMode.dialogue.lines.forEach(line => {
      if (line.characterId === character.id || line.speaker === oldName) {
        line.characterId = character.id;
        line.speaker = character.name;
        if (!Number.isFinite(Number(line.frame))) line.frame = character.frame;
      }
    });
    if (character.role !== "actor" && characterStartLineSelect) {
      character.startLine = Math.max(0, Math.min(Number(characterStartLineSelect.value) || 0, state.playMode.dialogue.lines.length - 1));
      const nodes = state.playMode?.nodeEditor?.nodes || [];
      nodes.filter(node => node?.type === "eventInteract" && String(node.data?.character || "") === String(character.id)).forEach(eventNode => {
        const dialogueNode = nodes.find(node => node?.id === eventNode.next && node?.type === "actionDialogue" && String(node.data?.character || "") === String(character.id));
        if (dialogueNode) dialogueNode.data.line = character.startLine;
      });
    }
    saveLocal();
    renderDialogueControls();
    drawPlayScene();
    window.PixelBugNodeEditor?.render?.();
  }
  function addDialogueCharacter(duplicate = false) {
    pushHistory();
    saveCharacterEdits();
    const source = duplicate ? clone(state.playMode.dialogue.characters[selectedDialogueCharacter] || state.playMode.dialogue.characters[0]) : makeDialogueCharacter(`NPC ${state.playMode.dialogue.characters.length}`, 0, state.playMode.dialogue.characters.length % 2 ? "right" : "left", "npc");
    source.role = "npc";
    source.visible = true;
    source.id = `char-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    source.name = duplicate ? `${source.name} Copy`.slice(0, 32) : source.name;
    state.playMode.dialogue.characters.push(source);
    selectedDialogueCharacter = state.playMode.dialogue.characters.length - 1;
    renderDialogueCharacters();
    renderPlayPropDialogueOptions();
    renderDialogueControls();
    drawPlayScene();
    saveLocal();
  }
  function deleteDialogueCharacter() {
    if (!state.playMode.dialogue.characters || state.playMode.dialogue.characters.length <= 1) return;
    if ((state.playMode.dialogue.characters[selectedDialogueCharacter] || {}).role === "actor") { setStatus("The actor is required for dialogue and cannot be deleted."); return; }
    pushHistory();
    const removed = state.playMode.dialogue.characters.splice(selectedDialogueCharacter, 1)[0];
    selectedDialogueCharacter = Math.max(0, Math.min(selectedDialogueCharacter, state.playMode.dialogue.characters.length - 1));
    const fallback = state.playMode.dialogue.characters[selectedDialogueCharacter] || state.playMode.dialogue.characters[0];
    state.playMode.dialogue.lines.forEach(line => {
      if (line.characterId === removed.id) { line.characterId = fallback.id; line.speaker = fallback.name; line.frame = fallback.frame; }
    });
    state.playMode.props.forEach(prop => {
      if (prop.dialogueCharacterId === removed.id) prop.dialogueCharacterId = "";
    });
    renderDialogueCharacters();
    renderPlayPropDialogueOptions();
    renderDialogueControls();
    drawPlayScene();
    saveLocal();
    window.PixelBugNodeEditor?.render?.();
  }
  function renderDialogueControls() {
    if (!dialogueLineSelect) return;
    normalizeProject();
    const dialogue = state.playMode.dialogue;
    dialogueLineSelect.innerHTML = "";
    dialogue.lines.forEach((line, index) => {
      const character = dialogueCharacterById(line.characterId);
      const option = document.createElement("option");
      option.value = String(index);
      option.textContent = `${index + 1}: ${line.speaker || character.name || "Character"}`;
      dialogueLineSelect.appendChild(option);
    });
    const line = currentDialogueLine();
    const activeCharacter = dialogueCharacterById(line.characterId);
    dialogueEnabledInput.checked = dialogue.enabled !== false;
    dialogueLineSelect.value = String(dialogue.currentLine);
    if (dialogueCharacterSelect) {
      dialogueCharacterSelect.innerHTML = "";
      dialogue.characters.forEach(character => {
        const option = document.createElement("option");
        option.value = character.id;
        option.textContent = character.name;
        dialogueCharacterSelect.appendChild(option);
      });
      dialogueCharacterSelect.value = activeCharacter.id;
    }
    dialogueSpeakerInput.value = line.speaker || activeCharacter.name || "Character";
    if (dialogueTextInput) {
      dialogueTextInput.value = line.text || "";
      dialogueDraftText = dialogueTextInput.value;
    }
    frameOptions(dialogueFrameSelect, line.frame ?? activeCharacter.frame);
    if (dialogueNextLineSelect) {
      dialogueNextLineSelect.innerHTML = "";
      const endOption = document.createElement("option");
      endOption.value = "-1";
      endOption.textContent = "End conversation";
      dialogueNextLineSelect.appendChild(endOption);
      dialogue.lines.forEach((nextLine, index) => {
        const option = document.createElement("option");
        option.value = String(index);
        option.textContent = `${index + 1}: ${nextLine.speaker || dialogueCharacterById(nextLine.characterId).name || "Character"}`;
        dialogueNextLineSelect.appendChild(option);
      });
      dialogueNextLineSelect.value = String(Number.isFinite(Number(line.nextLine)) ? Number(line.nextLine) : -1);
    }
    dialogueTypewriterBtn?.setAttribute("aria-pressed", String(dialogue.typewriter !== false));
    renderDialogueNodeTree();
  }
  function renderDialogueNodeTree() {
    if (!dialogueNodeTree || !state.playMode?.dialogue) return;
    const dialogue = state.playMode.dialogue;
    dialogueNodeTree.innerHTML = "";
    const startsByLine = new Map();
    interactionDialogueCharacters().forEach(character => {
      const lineIndex = Math.max(0, Math.min(Number(character.startLine) || 0, dialogue.lines.length - 1));
      if (!startsByLine.has(lineIndex)) startsByLine.set(lineIndex, []);
      startsByLine.get(lineIndex).push(character.name);
    });
    dialogue.lines.forEach((line, index) => {
      const character = dialogueCharacterById(line.characterId);
      const node = document.createElement("button");
      node.type = "button";
      node.className = `dialogue-node ${index === dialogue.currentLine ? "active" : ""}`;
      node.setAttribute("aria-pressed", String(index === dialogue.currentLine));
      const starts = startsByLine.get(index) || [];
      const startLabel = starts.length ? `<span class="dialogue-node-tag">Starts: ${escapeHtml(starts.join(", "))}</span>` : "";
      node.setAttribute("aria-label", `Text event ${index + 1}, ${line.speaker || character.name || "Character"}, ${starts.length ? `starts ${starts.join(", ")}` : "not an NPC start"}. ${String(line.text || "Empty line").slice(0, 120)}`);
      node.innerHTML = `<strong>${index + 1}. ${escapeHtml(line.speaker || character.name || "Character")}</strong>${startLabel}<span>${escapeHtml(String(line.text || "Empty line").slice(0, 90))}</span>`;
      node.onclick = () => selectDialogueLine(index);
      dialogueNodeTree.appendChild(node);
      const nextIndex = Number(line.nextLine);
      const link = document.createElement("div");
      link.className = `dialogue-node-link ${nextIndex >= 0 && nextIndex < dialogue.lines.length ? "has-next" : "is-end"}`;
      link.textContent = nextIndex >= 0 && nextIndex < dialogue.lines.length ? `→ line ${nextIndex + 1}` : "■ end";
      dialogueNodeTree.appendChild(link);
    });
  }
  function textEventOptions() {
    normalizeProject();
    return state.playMode.dialogue.lines.map((line, index) => {
      const character = dialogueCharacterById(line.characterId);
      const speaker = line.speaker || character.name || "Character";
      const copy = String(line.text || "Empty text event").replace(/\s+/g, " ").trim();
      return { index, id: `line-${index}`, label: `${index + 1}. ${speaker}: ${copy.slice(0, 48)}`, speaker, text: line.text || "", frame: Math.max(0, Math.min(Number(line.frame ?? character.frame) || 0, state.frames.length - 1)), characterId: line.characterId || character.id };
    });
  }
  function textEventOption(index = state.playMode.dialogue.currentLine) {
    const options = textEventOptions();
    return options[Math.max(0, Math.min(Number(index) || 0, options.length - 1))] || options[0] || null;
  }
  function textEventMessage(index) {
    const option = textEventOption(index);
    if (!option) return "";
    return String(option.text || `${option.speaker} speaks.`).slice(0, 180);
  }
  function previewCurrentTextEvent() {
    if (!state.playMode?.dialogue) return;
    saveDialogueEdits({ render: false });
    state.playMode.dialogue.enabled = true;
    resetDialogueTypewriter();
    renderDialogueControls();
    drawPlayScene();
    saveLocal();
    setStatus("Text event previewed.");
  }
  function createNodeFromCurrentTextEvent(kind = "message") {
    saveDialogueEdits({ render: false });
    const option = textEventOption();
    const created = window.PixelBugNodeEditor?.createTextEventNode?.({ kind, ...option });
    renderDialogueControls();
    saveLocal();
    if (!created) setStatus("Open Game Rules to create a text rule.");
  }
  function attachCurrentTextEventToNode() {
    saveDialogueEdits({ render: false });
    const option = textEventOption();
    const attached = window.PixelBugNodeEditor?.attachTextEventToSelectedNode?.(option);
    renderDialogueControls();
    saveLocal();
    if (!attached) setStatus("Select a message or dialogue node before attaching this text event.");
  }

  return {
    frameOptions, renderDialogueCharacters, saveCharacterEdits, addDialogueCharacter, deleteDialogueCharacter,
    renderDialogueControls, renderDialogueNodeTree, textEventOptions, textEventMessage, previewCurrentTextEvent,
    createNodeFromCurrentTextEvent, attachCurrentTextEventToNode
  };
})();
