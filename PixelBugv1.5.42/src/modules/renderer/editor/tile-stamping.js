const {
  normalizeTilemapState, activeTile, saveLocalTileLibrary, loadLocalTileLibrary, renderTilemapPanel,
  pixelsToPreviewElement, saveSelectionAsTile, deleteActiveTile, stampTileAt
} = (() => {
  // Module state
  const STORAGE_TILE_LIBRARY_KEY = "pixel-bug-tile-library";

  // Tilemap tools
  function normalizeTilemapState(input = {}) {
    const tiles = Array.isArray(input.tiles) ? input.tiles : [];
    const cleanTiles = tiles
      .filter(tile => tile && Array.isArray(tile.pixels) && Number(tile.w) > 0 && Number(tile.h) > 0)
      .slice(0, 80)
      .map((tile, index) => ({
        id: String(tile.id || `tile-${index + 1}`),
        name: String(tile.name || `Tile ${index + 1}`).slice(0, 40),
        w: Math.max(1, Math.min(128, Number(tile.w) || tile.pixels[0]?.length || 1)),
        h: Math.max(1, Math.min(128, Number(tile.h) || tile.pixels.length || 1)),
        pixels: tile.pixels.slice(0, 128).map(row => Array.isArray(row) ? row.slice(0, 128).map(c => isHexColor(c) ? c : null) : [])
      }));
    const activeId = cleanTiles.some(tile => tile.id === input.activeTileId) ? input.activeTileId : (cleanTiles[0]?.id || "");
    return { activeTileId: activeId, tiles: cleanTiles, map: WorkflowFeatures.normalizeTileMap(input.map || {}), repeat: window.PixelBugTileRepeatWorkflow.normalizeSettings(input.repeat), terrain: window.PixelBugTerrainHeightmap.normalize(input.terrain, cleanTiles) };
  }
  function activeTile() {
    state.tilemap = normalizeTilemapState(state.tilemap);
    return state.tilemap.tiles.find(tile => tile.id === state.tilemap.activeTileId) || null;
  }
  function saveLocalTileLibrary() {
    try { localStorage.setItem(STORAGE_TILE_LIBRARY_KEY, JSON.stringify(state.tilemap?.tiles || [])); } catch (_err) {}
  }
  function loadLocalTileLibrary() {
    try {
      if (state.tilemap?.tiles?.length) return;
      const saved = JSON.parse(localStorage.getItem(STORAGE_TILE_LIBRARY_KEY) || "[]");
      if (!Array.isArray(saved) || !saved.length) return;
      state.tilemap = normalizeTilemapState({ tiles: saved, activeTileId: saved[0]?.id || "" });
    } catch (_err) {}
  }
  function renderTilemapPanel() {
    if (!tilemapSelect) return;
    state.tilemap = normalizeTilemapState(state.tilemap);
    tilemapSelect.innerHTML = "";
    if (!state.tilemap.tiles.length) {
      const option = document.createElement("option");
      option.value = "";
      option.textContent = "No saved tiles";
      tilemapSelect.appendChild(option);
    } else {
      state.tilemap.tiles.forEach(tile => {
        const option = document.createElement("option");
        option.value = tile.id;
        option.textContent = `${tile.name} (${tile.w}×${tile.h})`;
        option.selected = tile.id === state.tilemap.activeTileId;
        tilemapSelect.appendChild(option);
      });
    }
    tileRepeatController?.refresh(); if (tilemapStampBtn) {
      tilemapStampBtn.textContent = tileStampMode ? "Stamp On" : "Stamp Off";
      tilemapStampBtn.setAttribute("aria-pressed", String(tileStampMode));
    }
  }
  function pixelsToPreviewElement(pixels, w, h) {
    const box = document.createElement("div");
    box.className = "tile-preview-grid";
    box.style.gridTemplateColumns = `repeat(${w}, 1fr)`;
    box.style.aspectRatio = `${w} / ${h}`;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const cell = document.createElement("span");
      const c = pixels[y]?.[x];
      if (c) cell.style.background = c;
      box.appendChild(cell);
    }
    return box;
  }
  function saveSelectionAsTile() {
    if (!selectionBox) return setStatus("Make a selection before saving a tile.");
    const data = extractPixels(selectionBox, false);
    const id = `tile-${Date.now().toString(36)}`;
    const tile = { id, name: `Tile ${state.tilemap.tiles.length + 1}`, ...data };
    state.tilemap.tiles.push(tile);
    state.tilemap.activeTileId = id;
    activeTileId = id;
    tileStampMode = true;
    renderTilemapPanel();
    saveLocalTileLibrary();
    saveLocal();
    setStatus("Selection saved as a project tile.");
  }
  function deleteActiveTile() {
    const tile = activeTile();
    if (!tile) return setStatus("No tile selected.");
    state.tilemap.tiles = state.tilemap.tiles.filter(item => item.id !== tile.id);
    state.tilemap.activeTileId = state.tilemap.tiles[0]?.id || "";
    activeTileId = state.tilemap.activeTileId;
    if (!activeTile()) tileStampMode = false;
    renderTilemapPanel();
    saveLocalTileLibrary();
    saveLocal();
    setStatus("Tile deleted.");
  }
  function stampTileAt(x, y) {
    const tile = activeTile();
    if (!tile) return false;
    tile.pixels.forEach((row, yy) => row.forEach((c, xx) => {
      if (!c) return;
      mirroredPoints(x + xx, y + yy).forEach(point => paintPixel(point.x, point.y, c, layer().pixels));
    }));
    return true;
  }

  return {
    normalizeTilemapState, activeTile, saveLocalTileLibrary, loadLocalTileLibrary, renderTilemapPanel,
    pixelsToPreviewElement, saveSelectionAsTile, deleteActiveTile, stampTileAt
  };
})();
