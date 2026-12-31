const {
  openPixelizerModal, closePixelizerModal, openCustomSizeModal, closeCustomSizeModal, applyCustomSize
} = (() => {
  // Modal controls
  function openPixelizerModal() {
    syncPixelizerSizeToProject();
    pixelizerOverlay.hidden = false;
    if (importedImage) schedulePixelizerPreview();
    else clearPixelizerPreview();
    openPixelizerBtn.setAttribute("aria-expanded", "true");
    setTimeout(() => imageImportInput.focus(), 0);
  }
  function closePixelizerModal() {
    pixelizerOverlay.hidden = true;
    openPixelizerBtn.setAttribute("aria-expanded", "false");
    openPixelizerBtn.focus();
  }
  function openCustomSizeModal() {
    customSizeInput.value = `${projectWidth()}x${projectHeight()}`;
    customSizeOverlay.hidden = false;
    customSizeBtn.setAttribute("aria-expanded", "true");
    setTimeout(() => customSizeInput.focus(), 0);
  }
  function closeCustomSizeModal() {
    customSizeOverlay.hidden = true;
    customSizeBtn.setAttribute("aria-expanded", "false");
    customSizeBtn.focus();
  }
  function applyCustomSize() {
    const raw = String(customSizeInput.value || "").toLowerCase().replace(/×/g, "x");
    const parts = raw.split("x").map(value => Math.floor(Number(value.trim()))).filter(Number.isFinite);
    const nextWidth = parts[0];
    const nextHeight = parts[1] || parts[0];
    if (!Number.isInteger(nextWidth) || !Number.isInteger(nextHeight) || nextWidth < 1 || nextHeight < 1 || nextWidth > 512 || nextHeight > 512) {
      return setStatus("Custom size must be 1–512, like 128x64.");
    }
    closeCustomSizeModal();
    resizeProject(nextWidth, nextHeight);
  }

  return {
    openPixelizerModal, closePixelizerModal, openCustomSizeModal, closeCustomSizeModal, applyCustomSize
  };
})();
