const {
  openPrivacyModal, closePrivacyModal, flattenedPixels, pixelsToCanvas, dataUrlBase64, exportPNG,
  animationFrameEntriesForExport, animationFramesForExport, spritesheetFrameName, saveBase64, exportGIF
} = (() => {
  // Privacy modal
  function openPrivacyModal() {
    privacyOverlay.hidden = false;
    openPrivacyBtn?.setAttribute("aria-expanded", "true");
    closePrivacyBtn?.focus();
  }
  function closePrivacyModal() {
    privacyOverlay.hidden = true;
    openPrivacyBtn?.setAttribute("aria-expanded", "false");
    openPrivacyBtn?.focus();
  }
  // Export helpers
  function flattenedPixels(f) {
    const c = document.createElement("canvas");
    c.width = projectWidth();
    c.height = projectHeight();
    const cx = c.getContext("2d", { willReadFrequently: true });
    cx.imageSmoothingEnabled = false;
    drawCompositedFrame(f, 1, cx);
    const data = cx.getImageData(0, 0, c.width, c.height).data;
    const out = blankPixels(projectWidth(), projectHeight());
    for (let y = 0; y < projectHeight(); y++) for (let x = 0; x < projectWidth(); x++) {
      const idx = (y * projectWidth() + x) * 4;
      if (data[idx + 3] < 20) continue;
      out[y][x] = rgbToHex(data[idx], data[idx + 1], data[idx + 2]);
    }
    return out;
  }
  function pixelsToCanvas(pixels, scale=1) { const c = document.createElement("canvas"); c.width = projectWidth() * scale; c.height = projectHeight() * scale; const cx = c.getContext("2d"); cx.imageSmoothingEnabled = false; for (let y=0;y<projectHeight();y++) for (let x=0;x<projectWidth();x++) if (pixels[y]?.[x]) { cx.fillStyle = pixels[y][x]; cx.fillRect(x*scale,y*scale,scale,scale); } return c; }
  function dataUrlBase64(url) { return url.replace(/^data:image\/\w+;base64,/, ""); }
  async function exportPNG() { const c = pixelsToCanvas(flattenedPixels(frame()), 1); await saveBase64("Export PNG", "pixel-bug-frame.png", "PNG Image", "png", dataUrlBase64(c.toDataURL("image/png"))); }
  // Export order
  function animationFrameEntriesForExport() {
    const clip = activeAnimationClip();
    const indexes = [];
    for (let index = clip.start; index <= clip.end; index++) indexes.push(index);
    if (clip.loop === "pingpong" && indexes.length > 2) indexes.push(...indexes.slice(1, -1).reverse());
    return indexes.map((frameIndex, exportIndex) => ({ frame: state.frames[frameIndex], frameIndex, exportIndex }));
  }
  function animationFramesForExport() { return animationFrameEntriesForExport().map(entry => entry.frame); }
  function spritesheetFrameName(template, entry, clip) {
    return String(template || "frame-{index}")
      .replaceAll("{index}", String(entry.exportIndex + 1))
      .replaceAll("{frame}", String(entry.frameIndex + 1))
      .replaceAll("{tag}", String(entry.frame.tag || "frame"))
      .replaceAll("{clip}", String(clip.name || "clip"))
      .replace(/[^a-z0-9._-]+/gi, "-")
      .slice(0, 80) || `frame-${entry.exportIndex + 1}`;
  }
  async function saveBase64(title, defaultPath, name, ext, data) { const res = await window.pixelBug.saveFile({ title, defaultPath, filters:[{name, extensions:[ext]}], data, encoding:"base64" }); setStatus(res.ok ? `Saved ${defaultPath}.` : "Save cancelled."); }
  async function exportGIF() { const gifBytes = encodeGif(animationFramesForExport().map(f => ({ pixels: flattenedPixels(f), delay: Math.max(2, Math.round(f.duration / 10)) })), projectWidth(), projectHeight()); const b64 = bytesToBase64(gifBytes); await saveBase64("Export Animated GIF", "pixel-bug-animation.gif", "GIF Image", "gif", b64); }

  return {
    openPrivacyModal, closePrivacyModal, flattenedPixels, pixelsToCanvas, dataUrlBase64, exportPNG,
    animationFrameEntriesForExport, animationFramesForExport, spritesheetFrameName, saveBase64, exportGIF
  };
})();
