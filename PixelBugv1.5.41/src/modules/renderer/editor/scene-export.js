const {
  exportPlayScenePNG, exportPlaySceneGIF
} = (() => {
  function playScenePixelsFromCanvas(sourceCanvas, maxWidth = 480) {
    const ratio = Math.min(1, maxWidth / sourceCanvas.width);
    const w = Math.max(1, Math.round(sourceCanvas.width * ratio));
    const h = Math.max(1, Math.round(sourceCanvas.height * ratio));
    const tmp = document.createElement("canvas");
    tmp.width = w;
    tmp.height = h;
    const tx = tmp.getContext("2d", { willReadFrequently: true });
    tx.imageSmoothingEnabled = false;
    tx.drawImage(sourceCanvas, 0, 0, w, h);
    const data = tx.getImageData(0, 0, w, h).data;
    const pixels = Array.from({ length: h }, () => Array.from({ length: w }, () => "#ffffff"));
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        pixels[y][x] = rgbToHex(data[i], data[i + 1], data[i + 2]);
      }
    }
    return { pixels, w, h };
  }
  async function exportPlayScenePNG() {
    if (!playCanvas) return;
    const wasRunning = playRunning;
    if (wasRunning) setPlayRunning(false);
    drawPlayScene();
    await saveBase64("Export Play Scene PNG", "pixel-bug-play-scene.png", "PNG Image", "png", dataUrlBase64(playCanvas.toDataURL("image/png")));
  }
  async function exportPlaySceneGIF() {
    if (!playCanvas) return;
    const wasRunning = playRunning;
    if (wasRunning) setPlayRunning(false);
    syncPlayCanvasSize();
    const original = clone(playActor);
    const actorMetrics = playActorMetrics();
    const actorW = actorMetrics.w;
    const ground = Math.max(32, Math.min(Number(state.playMode.groundY) || playCanvas.height - 48, playCanvas.height - 8));
    const frames = [];
    const total = 32;
    for (let i = 0; i < total; i++) {
      const t = total <= 1 ? 0 : i / (total - 1);
      playActor.x = Math.round(24 + (playCanvas.width - actorW - 48) * t);
      playActor.y = ground - actorMetrics.h;
      playActor.vx = 3;
      playActor.vy = 0;
      playActor.grounded = true;
      playActor.facing = 1;
      drawPlayScene();
      const snap = playScenePixelsFromCanvas(playCanvas, 480);
      frames.push({ pixels: snap.pixels, delay: 6 });
    }
    const first = playScenePixelsFromCanvas(playCanvas, 480);
    playActor = original;
    drawPlayScene();
    const gifBytes = encodeGif(frames, first.w, first.h);
    await saveBase64("Export Play Scene GIF", "pixel-bug-play-scene.gif", "GIF Image", "gif", bytesToBase64(gifBytes));
  }

  return {
    exportPlayScenePNG, exportPlaySceneGIF
  };
})();
