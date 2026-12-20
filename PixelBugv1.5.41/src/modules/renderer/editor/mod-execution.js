const {
  setModMode, pushModHistory, clearModEffectPreview, undoModPreview, redoModPreview, resetModPreview,
  clearModPreview, syncModSourceControls, drawModPreview, getModPixel, validateModDraft, scheduleModDraftSave,
  restoreModDraft, newModDraft, runModBrushCode, runModEffectCode, applyBrushDots, stampModBrush,
  runModEffect, loadModBrushExample, loadModEffectExample, scheduleModEffect, cleanModId, applyModPlayUi,
  installCurrentModDraft, exportModPack, importModPack, renderPluginAssets, saveExtensionPrefs,
  loadExtensionPrefs, exportAssetPack, importAssetPack, pixelLayerFacade, runScriptConsole
} = (() => {
  // Module state
  let customEffects = [];
  let modEffectPreviewPixels = null;
  let modDraftTimer = null;
  const MOD_DRAFT_KEY = "pixel-bug-mod-draft-v2";

  function setModMode(enabled) {
    if (enabled) modeWorkflowController.beforeEnter("mod");
    modMode = Boolean(enabled); document.body.classList.toggle("mod-mode", modMode); syncTouchLayout(); syncRearrangeAvailability();
    if (modModeBtn) { modModeBtn.setAttribute("aria-pressed", String(modMode)); modModeBtn.textContent = modMode ? "Base Mode" : "Mod Mode"; }
    if (modSandboxPanel) { modSandboxPanel.hidden = !modMode; modSandboxPanel.toggleAttribute("aria-hidden", !modMode); modSandboxPanel.style.display = modMode ? "block" : ""; }
    if (!modMode) { modPointerDown = false; clearTimeout(modPreviewTimer); if (modSandboxPanel) modSandboxPanel.style.display = ""; window.pixelBug.resetModRunner().catch(() => {}); setModRunnerStatus("Mod runner stopped."); setStatus("Mod Mode off."); return; }
    if (modPlayUiCode && !modPlayUiCode.value.trim()) modPlayUiCode.value = stringifyPlayUiMod();
    try { resetModPreview(false, false); renderModControls(); syncModSourceControls(); syncModHistoryControls(); drawModPreview(); modSandboxPanel?.scrollIntoView?.({ block: "start" }); setStatus("Mod Mode on. Build, test, validate, and package mods here."); }
    catch (err) { console.error("Mod Mode failed to draw", err); setStatus(`Mod Mode opened, but preview failed: ${err.message}`); }
  }
  function modPreviewSource() { return modEffectPreviewPixels || modPreviewPixels; }
  function syncModHistoryControls() { const value = modHistory.state(); if (modUndoBtn) modUndoBtn.disabled = !value.canUndo; if (modRedoBtn) modRedoBtn.disabled = !value.canRedo; }
  function pushModHistory() { if (!modPreviewPixels) return; modHistory.push(modPreviewPixels); syncModHistoryControls(); }
  function clearModEffectPreview() { modEffectPreviewPixels = null; }
  function refreshModPreview() { clearModEffectPreview(); drawModPreview(); if (modLivePreview) scheduleModEffect(); }
  function undoModPreview() { if (!modPreviewPixels) return; const next = modHistory.undo(modPreviewPixels); if (!next) return; modPreviewPixels = next; refreshModPreview(); syncModHistoryControls(); setStatus("Mod test canvas undone."); }
  function redoModPreview() { if (!modPreviewPixels) return; const next = modHistory.redo(modPreviewPixels); if (!next) return; modPreviewPixels = next; refreshModPreview(); syncModHistoryControls(); setStatus("Mod test canvas redone."); }
  function resetModPreview(announce = true, recordHistory = true) {
    if (recordHistory && modPreviewPixels) pushModHistory();
    if (modUseCanvasInput?.checked) modPreviewPixels = flattenedPixels(frame());
    else { modPreviewPixels = blankPixels(projectWidth(), projectHeight()); const midY = Math.floor(projectHeight() / 2), midX = Math.floor(projectWidth() / 2); for (let x = 3; x < projectWidth() - 3; x++) paintPixel(x, midY, "#777777", modPreviewPixels); for (let y = 3; y < projectHeight() - 3; y++) paintPixel(midX, y, "#777777", modPreviewPixels); }
    clearModEffectPreview(); drawModPreview(); syncModHistoryControls(); if (modLivePreview) scheduleModEffect();
    if (announce) setStatus(modUseCanvasInput?.checked ? "Current canvas copied into the mod test source." : "Mod test source reset.");
  }
  function clearModPreview() { if (modPreviewPixels) pushModHistory(); modPreviewPixels = blankPixels(projectWidth(), projectHeight()); refreshModPreview(); syncModHistoryControls(); setStatus("Mod test canvas cleared."); }
  function renderModControls() {
    if (modBrushSelect) { const selected = modBrushSelect.value || activeBrushId; modBrushSelect.innerHTML = ""; allBrushes().forEach(brush => { const option = document.createElement("option"); option.value = brush.id; option.textContent = brush.name; modBrushSelect.appendChild(option); }); modBrushSelect.value = allBrushes().some(brush => brush.id === selected) ? selected : activeBrushId; }
    if (modEffectSelect) { const selected = modEffectSelect.value; modEffectSelect.innerHTML = ""; PixelBug.effects.forEach(effect => { const option = document.createElement("option"); option.value = effect.id; option.textContent = effect.name || effect.id; modEffectSelect.appendChild(option); }); if (selected && PixelBug.effects.has(selected)) modEffectSelect.value = selected; }
  }
  function syncModSourceControls() {
    const brushInstalled = modBrushSourceSelect?.value === "installed", effectInstalled = modEffectSourceSelect?.value === "installed";
    if (modBrushCode) modBrushCode.readOnly = brushInstalled; if (modEffectCode) modEffectCode.readOnly = effectInstalled;
    modBrushCode?.closest(".mod-code-card")?.setAttribute("data-source", brushInstalled ? "installed" : "code"); modEffectCode?.closest(".mod-code-card")?.setAttribute("data-source", effectInstalled ? "installed" : "code");
    if (modBrushSelect) modBrushSelect.disabled = !brushInstalled; if (modEffectSelect) modEffectSelect.disabled = !effectInstalled;
    if (modExampleDotBtn) modExampleDotBtn.disabled = brushInstalled; if (modExamplePlusBtn) modExamplePlusBtn.disabled = brushInstalled; if (modExampleInvertBtn) modExampleInvertBtn.disabled = effectInstalled; if (modExampleOutlineBtn) modExampleOutlineBtn.disabled = effectInstalled;
  }
  function modCellSize() { if (!modPreviewCanvas) return 1; return Math.min(modPreviewCanvas.width / projectWidth(), modPreviewCanvas.height / projectHeight()); }
  function drawModPreview() {
    if (!modPreviewCtx || !modPreviewCanvas) return; if (!modPreviewPixels) resetModPreview(false, false);
    modPreviewCtx.imageSmoothingEnabled = false; modPreviewCtx.fillStyle = canvasBackgroundColor(); modPreviewCtx.fillRect(0, 0, modPreviewCanvas.width, modPreviewCanvas.height);
    const scale = modCellSize(); (modPreviewSource() || []).forEach((row, y) => row.forEach((px, x) => { if (!px) return; modPreviewCtx.fillStyle = px; modPreviewCtx.fillRect(Math.floor(x * scale), Math.floor(y * scale), Math.ceil(scale), Math.ceil(scale)); }));
  }
  function getModPixel(e) { const rect = modPreviewCanvas.getBoundingClientRect(), scale = modCellSize(); return { x: Math.max(0, Math.min(projectWidth() - 1, Math.floor((e.clientX - rect.left) * (modPreviewCanvas.width / rect.width) / scale))), y: Math.max(0, Math.min(projectHeight() - 1, Math.floor((e.clientY - rect.top) * (modPreviewCanvas.height / rect.height) / scale))) }; }
  function validateModCode(code) { return ModCodePolicy.validate(code); }
  function setModRunnerStatus(message) { if (modRunnerStatus) modRunnerStatus.textContent = String(message || ""); }
  function selectedModPermissions() { return ModPermissions.sanitize([modPermissionCanvasRead?.checked ? "canvas.read" : "", modPermissionPixelsWrite?.checked ? "pixels.write" : "", modPermissionPlayUi?.checked ? "play-ui.write" : ""]); }
  function currentModPackageFields() { return { brushCode: modIncludeBrush?.checked === false ? "" : modBrushCode?.value || "", effectCode: modIncludeEffect?.checked === false ? "" : modEffectCode?.value || "", playUiCode: modIncludePlayUi?.checked === false ? "" : modPlayUiCode?.value || "" }; }
  function requireModPermissions(required) { const permissions = selectedModPermissions(), authorization = ModPermissions.authorize(permissions, required); if (!authorization.ok) throw new Error(`Permission required: ${ModPermissions.describe(authorization.missing).join(", ")}.`); return permissions; }
  function validateModDraft(announce = true) {
    const fields = currentModPackageFields();
    const result = ModWorkspace.validate({ name: modNameInput?.value, id: modIdInput?.value, brushCode: fields.brushCode, effectCode: fields.effectCode, playUiCode: fields.playUiCode, includeBrush: modIncludeBrush?.checked, includeEffect: modIncludeEffect?.checked, includePlayUi: modIncludePlayUi?.checked, permissions: selectedModPermissions() }, { validateCode: validateModCode, parsePlayUi: parsePlayUiModCode, requiredForPack: ModPermissions.requiredForPack, authorize: ModPermissions.authorize, describe: ModPermissions.describe });
    if (modValidationStatus) { const details = result.ok ? (result.warnings[0] || `Ready to export. Required permissions: ${ModPermissions.describe(result.required).join(", ") || "none"}.`) : result.issues.join(" "); modValidationStatus.textContent = details; modValidationStatus.dataset.state = result.ok ? "ok" : "error"; }
    if (announce) setStatus(result.ok ? "Mod validation passed." : `Mod validation: ${result.issues[0]}`); return result;
  }
  function modDraftPayload() { return ModWorkspace.cleanDraft({ name: modNameInput?.value, id: modIdInput?.value, brushCode: modBrushCode?.value, effectCode: modEffectCode?.value, playUiCode: modPlayUiCode?.value, brushSource: modBrushSourceSelect?.value, effectSource: modEffectSourceSelect?.value, brushId: modBrushSelect?.value, effectId: modEffectSelect?.value, includeBrush: modIncludeBrush?.checked, includeEffect: modIncludeEffect?.checked, includePlayUi: modIncludePlayUi?.checked, permissions: selectedModPermissions(), live: modLivePreview }); }
  function saveModDraft() { clearTimeout(modDraftTimer); try { localStorage.setItem(MOD_DRAFT_KEY, JSON.stringify(modDraftPayload())); if (modDraftStatus) modDraftStatus.textContent = "Draft autosaved on this device."; } catch (_error) { if (modDraftStatus) modDraftStatus.textContent = "Draft autosave unavailable."; } }
  function scheduleModDraftSave() { clearTimeout(modDraftTimer); if (modDraftStatus) modDraftStatus.textContent = "Saving draft…"; modDraftTimer = setTimeout(saveModDraft, 280); }
  function restoreModDraft() {
    let draft = null; try { draft = JSON.parse(localStorage.getItem(MOD_DRAFT_KEY) || "null"); } catch (_error) {} if (!draft) { syncModSourceControls(); return; }
    const clean = ModWorkspace.cleanDraft(draft); if (modNameInput) modNameInput.value = clean.name; if (modIdInput) modIdInput.value = clean.id; if (modBrushCode) modBrushCode.value = clean.brushCode; if (modEffectCode) modEffectCode.value = clean.effectCode; if (modPlayUiCode) modPlayUiCode.value = clean.playUiCode || stringifyPlayUiMod();
    if (modBrushSourceSelect) modBrushSourceSelect.value = clean.brushSource; if (modEffectSourceSelect) modEffectSourceSelect.value = clean.effectSource; if (modIncludeBrush) modIncludeBrush.checked = clean.includeBrush; if (modIncludeEffect) modIncludeEffect.checked = clean.includeEffect; if (modIncludePlayUi) modIncludePlayUi.checked = clean.includePlayUi;
    if (modPermissionCanvasRead) modPermissionCanvasRead.checked = clean.permissions.includes("canvas.read"); if (modPermissionPixelsWrite) modPermissionPixelsWrite.checked = clean.permissions.includes("pixels.write"); if (modPermissionPlayUi) modPermissionPlayUi.checked = clean.permissions.includes("play-ui.write"); modLivePreview = clean.live; if (modLiveBtn) modLiveBtn.setAttribute("aria-pressed", String(modLivePreview));
    renderModControls(); if (clean.brushId && Array.from(modBrushSelect?.options || []).some(option => option.value === clean.brushId)) modBrushSelect.value = clean.brushId; if (clean.effectId && Array.from(modEffectSelect?.options || []).some(option => option.value === clean.effectId)) modEffectSelect.value = clean.effectId;
    modIdTouched = clean.id !== cleanModId(clean.name); syncModSourceControls(); if (modDraftStatus) modDraftStatus.textContent = "Local mod draft restored.";
  }
  function newModDraft() {
    if (!window.confirm("Clear the current Mod Mode draft and start a new one?")) return;
    if (modNameInput) modNameInput.value = "My Mod"; if (modIdInput) modIdInput.value = "my-mod"; if (modBrushCode) modBrushCode.value = "return [{ x, y, color }];"; if (modEffectCode) modEffectCode.value = "return pixels.map(row => row.map(px => px));"; if (modPlayUiCode) modPlayUiCode.value = stringifyPlayUiMod();
    if (modBrushSourceSelect) modBrushSourceSelect.value = "code"; if (modEffectSourceSelect) modEffectSourceSelect.value = "code"; if (modIncludeBrush) modIncludeBrush.checked = true; if (modIncludeEffect) modIncludeEffect.checked = false; if (modIncludePlayUi) modIncludePlayUi.checked = false;
    if (modPermissionCanvasRead) modPermissionCanvasRead.checked = true; if (modPermissionPixelsWrite) modPermissionPixelsWrite.checked = true; if (modPermissionPlayUi) modPermissionPlayUi.checked = false; modLivePreview = false; if (modLiveBtn) modLiveBtn.setAttribute("aria-pressed", "false"); modIdTouched = false; modHistory.clear(); syncModHistoryControls(); syncModSourceControls(); resetModPreview(false, false); saveModDraft(); validateModDraft(false); setStatus("New mod draft created.");
  }
  // Mod execution
  async function runModBrushCode(code, x, y, brushColor, pixels) {
    const source = validateModCode(code).trim(); if (!source) return null; setModRunnerStatus("Running brush code in the restricted mod process.");
    try { const permissions = requireModPermissions(["canvas.read", "pixels.write"]); const result = await window.pixelBug.runModCode({ kind: "brush", code: source, permissions, payload: { x, y, color: brushColor, pixels: copyPixels(pixels), app: { width: projectWidth(), height: projectHeight() } } }); setModRunnerStatus("Brush code completed."); return result; }
    catch (error) { setModRunnerStatus(`Brush code stopped: ${error.message}`); throw error; }
  }
  async function runModEffectCode(code, pixels, effectColor) {
    const source = validateModCode(code).trim(); if (!source) return null; setModRunnerStatus("Running effect code in the restricted mod process.");
    try { const permissions = requireModPermissions(["canvas.read", "pixels.write"]); const result = await window.pixelBug.runModCode({ kind: "effect", code: source, permissions, payload: { pixels: copyPixels(pixels), app: { width: projectWidth(), height: projectHeight() }, color: effectColor } }); setModRunnerStatus("Effect code completed."); return result; }
    catch (error) { setModRunnerStatus(`Effect code stopped: ${error.message}`); throw error; }
  }
  // Paint output
  function applyBrushDots(result, x, y, brushColor, target) {
    if (result == null || result === false) return false; if (typeof result === "string") { paintPixel(x, y, result, target); return true; }
    const spots = Array.isArray(result) ? result : [result]; let painted = false;
    spots.forEach(spot => { if (spot == null || spot === false) return; if (typeof spot === "string") { paintPixel(x, y, spot, target); painted = true; return; } const px = Number.isFinite(Number(spot.x)) ? Number(spot.x) : x, py = Number.isFinite(Number(spot.y)) ? Number(spot.y) : y; paintPixel(px, py, spot.color || brushColor, target); painted = true; }); return painted;
  }
  function applyModBrushResult(result, x, y, brushColor) { return applyBrushDots(result, x, y, brushColor, modPreviewPixels); }
  async function stampModBrush(x, y) {
    if (!modPreviewPixels) resetModPreview(false, false);
    try {
      clearModEffectPreview();
      if (modBrushSourceSelect?.value === "installed") { const brush = allBrushes().find(item => item.id === modBrushSelect?.value); if (!brush) throw new Error("Choose an installed brush."); if (brush.code) { const result = await runModBrushCode(brush.code, x, y, color, modPreviewPixels); if (!applyModBrushResult(result, x, y, color)) paintPixel(x, y, color, modPreviewPixels); } else { const previousBrush = activeBrushId; activeBrushId = brush.id; stampBrush(x, y, color, modPreviewPixels); activeBrushId = previousBrush; } }
      else { const code = modBrushCode?.value.trim(); if (code) { const result = await runModBrushCode(code, x, y, color, modPreviewPixels); if (!applyModBrushResult(result, x, y, color)) paintPixel(x, y, color, modPreviewPixels); } else paintPixel(x, y, color, modPreviewPixels); }
      drawModPreview(); if (modLivePreview) scheduleModEffect();
    } catch (err) { setStatus(`Brush error: ${err.message}`); }
  }
  async function computeModEffect(base) { if (modEffectSourceSelect?.value === "installed") { const effect = PixelBug.effects.get(modEffectSelect?.value); if (!effect) throw new Error("Choose an installed effect."); return effect.code ? runModEffectCode(effect.code, base, color) : effect.apply(copyPixels(base), PixelBug); } const code = modEffectCode?.value.trim(); return code ? runModEffectCode(code, base, color) : base; }
  async function runModEffect(announce = true, commit = true) {
    if (!modPreviewPixels) resetModPreview(false, false);
    try { const base = copyPixels(modPreviewPixels), next = await computeModEffect(base); if (!Array.isArray(next)) { clearModEffectPreview(); drawModPreview(); if (announce) setStatus("Effect returned one value. Kept test source."); return false; } if (commit) { pushModHistory(); modPreviewPixels = next; clearModEffectPreview(); syncModHistoryControls(); } else modEffectPreviewPixels = next; drawModPreview(); if (announce) setStatus(commit ? "Effect applied once to the test source." : "Live effect preview updated."); return true; }
    catch (err) { clearModEffectPreview(); drawModPreview(); if (announce) setStatus(`Mod error: ${err.message}`); return false; }
  }
  function loadModBrushExample(kind) { if (!modBrushCode) return; if (modBrushSourceSelect) modBrushSourceSelect.value = "code"; modBrushCode.value = kind === "plus" ? `return [\n  { x, y, color },\n  { x: x - 1, y, color },\n  { x: x + 1, y, color },\n  { x, y: y - 1, color },\n  { x, y: y + 1, color }\n];` : "return [{ x, y, color }];"; syncModSourceControls(); scheduleModDraftSave(); setStatus(`${kind === "plus" ? "Plus" : "Dot"} brush example loaded.`); }
  function loadModEffectExample(kind) {
    if (!modEffectCode) return; if (modEffectSourceSelect) modEffectSourceSelect.value = "code";
    modEffectCode.value = kind === "outline" ? `function effect(x, y, pixel, getPixel, app, color) {\n  if (pixel) return pixel;\n  const near = getPixel(x - 1, y) || getPixel(x + 1, y) || getPixel(x, y - 1) || getPixel(x, y + 1);\n  return near ? color : null;\n}` : `function effect(r, g, b, a) {\n  return {\n    r: 255 - r,\n    g: 255 - g,\n    b: 255 - b,\n    a\n  };\n}`;
    syncModSourceControls(); scheduleModDraftSave(); setStatus("Effect example loaded."); if (modLivePreview) scheduleModEffect();
  }
  function scheduleModEffect() { if (!modMode || !modLivePreview) return; clearTimeout(modPreviewTimer); modPreviewTimer = setTimeout(() => runModEffect(false, false), 220); }
  function cleanModId(value) { return String(value || "my-mod").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "my-mod"; }
  function applyModPlayUi(announce = true) { try { requireModPermissions(["play-ui.write"]); const ui = parsePlayUiModCode(modPlayUiCode?.value || "{}"); state.playMode.ui = ui; schedulePlayDraw(); saveLocal(); if (announce) setStatus("Play UI mod applied."); return ui; } catch (err) { if (announce) setStatus(`Play UI error: ${err.message}`); return null; } }
  function installModPack(pack, announce = true, trusted = false) {
    window.PixelBugProjectGuard.inspect(pack, { maxDepth: 32, maxValues: 200000, maxStringChars: 1024 * 1024 }); if (!pack || pack.type !== "pixel-bug-mod") throw new Error("Not a Pixel Bug mod.");
    const manifest = ModPermissions.manifest(pack), authorization = ModPermissions.authorize(manifest.permissions, ModPermissions.requiredForPack(pack)); if (!authorization.ok) throw new Error(`Mod manifest is missing permissions: ${authorization.missing.join(", ")}`);
    if (!trusted) { const permissionList = ModPermissions.describe(manifest.permissions).map(item => `• ${item}`).join("\n"); if (!window.confirm(`Install this mod with these permissions?\n\n${permissionList}`)) throw new Error("Mod installation cancelled."); }
    if (modPermissionCanvasRead) modPermissionCanvasRead.checked = manifest.permissions.includes("canvas.read"); if (modPermissionPixelsWrite) modPermissionPixelsWrite.checked = manifest.permissions.includes("pixels.write"); if (modPermissionPlayUi) modPermissionPlayUi.checked = manifest.permissions.includes("play-ui.write"); if (modPermissionsStatus) modPermissionsStatus.textContent = `${manifest.permissions.length} mod permissions approved.`;
    const id = cleanModId(String(pack.id || pack.name).slice(0, 80)), name = String(pack.name || id).slice(0, 80);
    if (pack.brushCode) { const brushCode = validateModCode(pack.brushCode), brush = { id: `${id}-brush`, name: `${name} Brush`, pixels: [["#"]], code: brushCode }; customBrushes = [...customBrushes.filter(item => item.id !== brush.id), brush]; activeBrushId = brush.id; }
    if (pack.playUiCode || pack.playUi) state.playMode.ui = pack.playUi ? normalizePlayUiMod(pack.playUi) : parsePlayUiModCode(pack.playUiCode);
    if (pack.effectCode) { const code = validateModCode(pack.effectCode), effectId = `${id}-effect`; customEffects = [...customEffects.filter(effect => effect.id !== effectId), { id: effectId, name: `${name} Effect`, code }]; PixelBug.registerEffect(effectId, { name: `${name} Effect`, code, apply(pixels) { return pixels; } }); }
    renderBrushLab(); syncEffectSelect(); renderModControls(); saveExtensionPrefs(); schedulePlayDraw(); saveLocal(); if (announce) setStatus("Mod imported. Added to Base and Play Mode.");
  }
  function buildModPayload() {
    const validation = validateModDraft(false); if (!validation.ok) throw new Error(validation.issues[0]); const name = String(modNameInput?.value || "My Mod").trim() || "My Mod", id = cleanModId(modIdInput?.value || name), fields = currentModPackageFields(), playUi = fields.playUiCode.trim() ? parsePlayUiModCode(fields.playUiCode) : null;
    const payload = { type: "pixel-bug-mod", version: "1.3.0", id, name, brushCode: fields.brushCode, effectCode: fields.effectCode, playUiCode: fields.playUiCode, playUi, manifest: { permissions: selectedModPermissions() } }, authorization = ModPermissions.authorize(payload.manifest.permissions, ModPermissions.requiredForPack(payload)); if (!authorization.ok) throw new Error(`Enable required permissions before export: ${ModPermissions.describe(authorization.missing).join(", ")}.`); return payload;
  }
  function installCurrentModDraft() { const payload = buildModPayload(); installModPack(payload, false, true); saveModDraft(); setStatus("Draft installed into PixelBug for testing."); }
  async function exportModPack() { const payload = buildModPayload(), fileName = `${payload.id}.pbmod`; await saveBase64("Export Mod", fileName, "Pixel Bug Mod", "pbmod", btoa(unescape(encodeURIComponent(JSON.stringify(payload, null, 2))))); saveModDraft(); setStatus("Mod exported without changing the installed tools."); }
  function importModPack(file) {
    if (!file) return; if (file.size > 512 * 1024) { setStatus("Mod file too large."); return; } const reader = new FileReader();
    reader.onload = async () => { try { const pack = JSON.parse(String(reader.result || "{}")); installModPack(pack, true); if (modNameInput) modNameInput.value = pack.name || "My Mod"; if (modIdInput) modIdInput.value = cleanModId(pack.id || pack.name); if (modBrushCode) modBrushCode.value = pack.brushCode || ""; if (modEffectCode) modEffectCode.value = pack.effectCode || ""; if (modPlayUiCode) modPlayUiCode.value = pack.playUiCode || (pack.playUi ? stringifyPlayUiMod(pack.playUi) : stringifyPlayUiMod());
      if (modIncludeBrush) modIncludeBrush.checked = Boolean(String(pack.brushCode || "").trim()); if (modIncludeEffect) modIncludeEffect.checked = Boolean(String(pack.effectCode || "").trim()); if (modIncludePlayUi) modIncludePlayUi.checked = Boolean(pack.playUi || String(pack.playUiCode || "").trim()); const importedPermissions = ModPermissions.manifest(pack).permissions; if (modPermissionCanvasRead) modPermissionCanvasRead.checked = importedPermissions.includes("canvas.read"); if (modPermissionPixelsWrite) modPermissionPixelsWrite.checked = importedPermissions.includes("pixels.write"); if (modPermissionPlayUi) modPermissionPlayUi.checked = importedPermissions.includes("play-ui.write"); if (modBrushSourceSelect) modBrushSourceSelect.value = "code"; if (modEffectSourceSelect) modEffectSourceSelect.value = "code"; modIdTouched = true; syncModSourceControls(); resetModPreview(false, false); saveModDraft(); validateModDraft(false); if (modLivePreview) scheduleModEffect(); }
      catch (err) { setStatus(`Could not import mod: ${err.message}`); } if (modImportInput) modImportInput.value = ""; };
    reader.readAsText(file);
  }
  // Asset packs
  function renderPluginAssets() {
    if (!assetList) return;
    const parts = [
      `${customBrushes.length} custom brush${customBrushes.length === 1 ? "" : "es"}`,
      `${state.palettePresets?.length || 0} palette preset${state.palettePresets?.length === 1 ? "" : "s"}`,
      `${PixelBug.effects.size} effect${PixelBug.effects.size === 1 ? "" : "s"}`
    ];
    assetList.textContent = parts.join(" • ");
  }
  function saveExtensionPrefs() {
    try { localStorage.setItem("pixel-bug-extension-prefs", JSON.stringify({ customBrushes, customEffects, activeBrushId, brushLabSettings })); } catch (_err) {}
    renderPluginAssets();
  }
  function loadExtensionPrefs() {
    try {
      const saved = JSON.parse(localStorage.getItem("pixel-bug-extension-prefs") || "{}");
      window.PixelBugProjectGuard.inspect(saved, { maxDepth: 32, maxValues: 300000, maxStringChars: 2 * 1024 * 1024 });
      if (Array.isArray(saved.customBrushes)) customBrushes = saved.customBrushes.slice(0, 512).filter(brush => brush && brush.id && Array.isArray(brush.pixels));
      if (Array.isArray(saved.customEffects)) {
        customEffects = saved.customEffects.slice(0, 512).filter(effect => effect.id && effect.code).map(effect => ({ id: String(effect.id).slice(0, 80), name: String(effect.name || effect.id).slice(0, 80), code: validateModCode(effect.code) }));
        customEffects.forEach(effect => PixelBug.registerEffect(effect.id, {
          name: effect.name || effect.id,
          code: effect.code,
          apply(pixels) {
            return pixels;
          }
        }));
      }
      if (["dither25", "dither50", "dither75"].includes(saved.activeBrushId)) brushLabSettings = normalizeBrushLabSettings({ ...brushLabSettings, density: Number(saved.activeBrushId.slice(6)) });
      if (saved.activeBrushId) activeBrushId = normalizeBrushId(saved.activeBrushId);
      if (saved.brushLabSettings) brushLabSettings = normalizeBrushLabSettings({ ...brushLabSettings, ...saved.brushLabSettings });
    } catch (_err) {}
  }
  async function exportAssetPack() {
    const payload = { type: "pixel-bug-pack", version: "1.3.0", brushes: customBrushes, palettes: state.palettePresets };
    await saveBase64("Export Asset Pack", "pixel-bug-assets.pbpack", "Pixel Bug Pack", "pbpack", btoa(unescape(encodeURIComponent(JSON.stringify(payload, null, 2)))));
    setStatus("Asset pack exported.");
  }
  function importAssetPack(file) {
    if (!file) return;
    if (file.size > MAX_IMPORT_FILE_BYTES) { setStatus("Asset pack file too large."); return; }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const pack = JSON.parse(String(reader.result || "{}"));
        window.PixelBugProjectGuard.inspect(pack, { maxDepth: 48, maxValues: 1000000, maxStringChars: 4 * 1024 * 1024 });
        if (!pack || pack.type !== "pixel-bug-pack") throw new Error("Not a Pixel Bug asset pack.");
        if (Array.isArray(pack.brushes)) customBrushes = [...customBrushes, ...pack.brushes.slice(0, 512).filter(b => b && b.id && Array.isArray(b.pixels))];
        if (Array.isArray(pack.palettes)) state.palettePresets = [...state.palettePresets, ...pack.palettes.slice(0, MAX_PALETTE_PRESETS).filter(p => p && p.name && Array.isArray(p.colors))];
        normalizeProject();
        renderAll();
        renderBrushLab();
        saveExtensionPrefs();
        saveLocal();
        setStatus("Asset pack imported.");
      } catch (_err) { setStatus("Could not import asset pack."); }
    };
    reader.readAsText(file);
  }
  // Script console
  function pixelLayerFacade(targetLayer) {
    return {
      width: projectWidth(),
      height: projectHeight(),
      getPixel: (x, y) => targetLayer.pixels[y]?.[x] || null,
      setPixel: (x, y, c) => paintPixel(Number(x), Number(y), c, targetLayer.pixels),
      forEachPixel(callback) {
        for (let y = 0; y < projectHeight(); y++) for (let x = 0; x < projectWidth(); x++) {
          const next = callback(x, y, targetLayer.pixels[y][x]);
          if (next !== undefined) paintPixel(x, y, next, targetLayer.pixels);
        }
      }
    };
  }
  function runScriptConsole() {
    setStatus("Scripts run in Mod Mode.");
  }

  return {
    setModMode, pushModHistory, clearModEffectPreview, undoModPreview, redoModPreview, resetModPreview,
    clearModPreview, syncModSourceControls, drawModPreview, getModPixel, validateModDraft, scheduleModDraftSave,
    restoreModDraft, newModDraft, runModBrushCode, runModEffectCode, applyBrushDots, stampModBrush,
    runModEffect, loadModBrushExample, loadModEffectExample, scheduleModEffect, cleanModId, applyModPlayUi,
    installCurrentModDraft, exportModPack, importModPack, renderPluginAssets, saveExtensionPrefs,
    loadExtensionPrefs, exportAssetPack, importAssetPack, pixelLayerFacade, runScriptConsole
  };
})();
