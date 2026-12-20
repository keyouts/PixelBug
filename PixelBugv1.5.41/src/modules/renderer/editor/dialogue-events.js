const bindDialogueEvents = () => {
  openPrivacyBtn?.setAttribute("aria-haspopup", "dialog");
  openPrivacyBtn?.setAttribute("aria-expanded", "false");
  if (openPrivacyBtn) openPrivacyBtn.onclick = openPrivacyModal;
  if (closePrivacyBtn) closePrivacyBtn.onclick = closePrivacyModal;
  privacyOverlay.addEventListener("click", e => { if (e.target === privacyOverlay) closePrivacyModal(); });
  imageImportInput.onchange = e => {
    const file = e.target.files?.[0];
    e.target.value = "";
    loadImageFile(file);
  };
  pixelizeSizeInput.oninput = schedulePixelizerPreview;
  pixelizeColorsInput.oninput = schedulePixelizerPreview;
  pixelizeFitInput.onchange = schedulePixelizerPreview;
  if (pixelTextScaleInput) pixelTextScaleInput.oninput = updatePixelTextLabel;
  if (pixelTextInput) pixelTextInput.oninput = updatePixelTextLabel;
  $("#pixelize-import-btn").onclick = importPixelizedImage;

  if (characterNameInput) characterNameInput.oninput = saveCharacterEdits;
  [characterFrameSelect, characterPositionSelect, characterScaleInput, characterFlipInput, characterStartLineSelect].filter(Boolean).forEach(input => {
    input.oninput = saveCharacterEdits;
    input.onchange = saveCharacterEdits;
  });
  if (characterAddBtn) characterAddBtn.onclick = () => addDialogueCharacter(false);
  if (characterNodeBtn) characterNodeBtn.onclick = createCharacterInteractionNode;
  if (characterDuplicateBtn) characterDuplicateBtn.onclick = () => addDialogueCharacter(true);
  if (characterDeleteBtn) characterDeleteBtn.onclick = deleteDialogueCharacter;

  if (dialogueEnabledInput) dialogueEnabledInput.onchange = saveDialogueEdits;
  if (dialogueLineSelect) dialogueLineSelect.onchange = () => selectDialogueLine(dialogueLineSelect.value);
  if (dialogueCharacterSelect) dialogueCharacterSelect.onchange = () => {
    applyDialogueCharacterToCurrentLine(dialogueCharacterSelect.value);
    renderDialogueControls();
  };
  if (dialogueSpeakerInput) {
    dialogueSpeakerInput.oninput = () => { saveDialogueEdits(); };
    dialogueSpeakerInput.onchange = () => { saveDialogueEdits(); };
  }
  if (dialogueFrameSelect) {
    dialogueFrameSelect.oninput = applyDialoguePortraitFrameToCurrentLine;
    dialogueFrameSelect.onchange = applyDialoguePortraitFrameToCurrentLine;
  }
  if (dialogueNextLineSelect) dialogueNextLineSelect.onchange = () => {
    saveDialogueEdits();
    renderDialogueNodeTree();
  };
  if (dialogueTextInput) {
    dialogueTextInput.onkeydown = event => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        splitDialogueLineAtCursor();
      }
    };
    dialogueTextInput.oninput = () => { dialogueDraftText = dialogueTextInput.value; saveDialogueEdits({ render: false }); renderDialogueNodeTree(); drawPlayScene(); saveLocal(); };
    dialogueTextInput.onchange = () => { dialogueDraftText = dialogueTextInput.value; saveDialogueEdits({ splitMultiline: true }); renderDialogueControls(); window.PixelBugNodeEditor?.render?.(); };
  }
  if (dialoguePrevBtn) dialoguePrevBtn.onclick = () => selectDialogueLine(state.playMode.dialogue.currentLine - 1);
  if (dialogueNextBtn) dialogueNextBtn.onclick = () => selectDialogueLine(state.playMode.dialogue.currentLine + 1);
  if (dialogueAddBtn) {
    dialogueAddBtn.onpointerdown = () => { dialogueAddClickText = String(dialogueTextInput?.value ?? dialogueDraftText ?? ""); };
    dialogueAddBtn.onclick = () => addDialogueLine(false);
  }
  if (dialogueDuplicateBtn) dialogueDuplicateBtn.onclick = () => addDialogueLine(true);
  if (dialogueDeleteBtn) dialogueDeleteBtn.onclick = deleteDialogueLine;
  if (dialogueTypewriterBtn) dialogueTypewriterBtn.onclick = () => {
    pushHistory();
    state.playMode.dialogue.typewriter = state.playMode.dialogue.typewriter === false;
    resetDialogueTypewriter();
    renderDialogueControls();
    drawPlayScene();
    saveLocal();
  };
  if (textEventPreviewBtn) textEventPreviewBtn.onclick = previewCurrentTextEvent;
  if (textEventMessageNodeBtn) textEventMessageNodeBtn.onclick = () => createNodeFromCurrentTextEvent("message");
  if (textEventDialogueNodeBtn) textEventDialogueNodeBtn.onclick = () => createNodeFromCurrentTextEvent("dialogue");
  if (textEventAttachNodeBtn) textEventAttachNodeBtn.onclick = attachCurrentTextEventToNode;
};
