(() => {
  "use strict";
  function create({ document, stamps, stationery, contours, products }) {
    const { stampWashiLayout, drawStampWashiStripPath, drawStampWashiSeam } = stamps;
    function drawPrintTile(ctxTarget, sourceCanvas, x, y, w, h, settings = null) {
      ctxTarget.imageSmoothingEnabled = settings?.resampleMode === "smooth";
      ctxTarget.drawImage(sourceCanvas, x, y, w, h);
    }

    function scaledStickerCanvas(sourceCanvas, sizePx, borderPx, settings = null) {
      const output = document.createElement("canvas");
      stationery.checkSize(sizePx + borderPx * 2, sizePx + borderPx * 2);
      output.width = sizePx + borderPx * 2;
      output.height = sizePx + borderPx * 2;
      const out = output.getContext("2d");
      out.imageSmoothingEnabled = settings?.resampleMode === "smooth";
      out.clearRect(0, 0, output.width, output.height);
      out.fillStyle = "#fff";
      if (settings?.stickerCutline !== "rectangle") {
        const shape = contours.shape(sourceCanvas, settings);
        out.beginPath();
        contours.appendPath(out, shape.paths);
        out.fill("evenodd");
        out.drawImage(sourceCanvas, borderPx, borderPx, sizePx, sizePx);
        return output;
      }
      for (let oy = -borderPx; oy <= borderPx; oy += Math.max(1, Math.floor(borderPx / 3) || 1)) {
        for (let ox = -borderPx; ox <= borderPx; ox += Math.max(1, Math.floor(borderPx / 3) || 1)) {
          if (ox * ox + oy * oy <= borderPx * borderPx) out.drawImage(sourceCanvas, borderPx + ox, borderPx + oy, sizePx, sizePx);
        }
      }
      out.globalCompositeOperation = "source-in";
      out.fillRect(0, 0, output.width, output.height);
      out.globalCompositeOperation = "source-over";
      out.drawImage(sourceCanvas, borderPx, borderPx, sizePx, sizePx);
      return output;
    }

    function scaledStickerLayerCanvas(sourceCanvas, sizePx, borderPx, settings = null) {
      const output = document.createElement("canvas");
      stationery.checkSize(sizePx + borderPx * 2, sizePx + borderPx * 2);
      output.width = sizePx + borderPx * 2;
      output.height = sizePx + borderPx * 2;
      const out = output.getContext("2d");
      out.imageSmoothingEnabled = settings?.resampleMode === "smooth";
      out.clearRect(0, 0, output.width, output.height);
      out.drawImage(sourceCanvas, borderPx, borderPx, sizePx, sizePx);
      return output;
    }

    function makePrintArtCanvas(settings, transparentBackground = false, sourceOverride = null, contentOnly = false) {
      const source = sourceOverride;
      const artPixels = Math.max(1, Math.round(settings.artWidth * settings.dpi));
      const bleedPixels = Math.round(settings.bleed * settings.dpi);
      const gapPixels = Math.round(settings.stickerGap * settings.dpi);
      const tilePixels = artPixels + bleedPixels * 2;
      const output = document.createElement("canvas");
      const dimensions = stationery.dimensions(settings);
      stationery.checkSize(dimensions.width, dimensions.height);
      output.width = dimensions.width;
      output.height = dimensions.height;
      const out = output.getContext("2d");
      out.imageSmoothingEnabled = false;
      if (settings.mode !== "stamp-washi" && !transparentBackground && !contentOnly) {
        out.fillStyle = "#fff";
        out.fillRect(0, 0, output.width, output.height);
      } else {
        out.clearRect(0, 0, output.width, output.height);
      }
      if (settings.mode === "single") {
        if (settings.showArt !== false) drawPrintTile(out, source, bleedPixels, bleedPixels, artPixels, artPixels, settings);
      } else if (settings.mode === "tile") {
        if (settings.showArt !== false) stationery.drawPattern(out, source, settings, bleedPixels, artPixels);
      } else if (settings.mode === "washi") {
        const tileSize = output.height;
        if (settings.showArt !== false) stationery.drawWashi(out, source, settings, output.width, tileSize);
      } else if (settings.mode === "stamp-washi") {
        const layout = stampWashiLayout(settings, output.width, output.height);
        if (!contentOnly) {
          out.save();
          drawStampWashiStripPath(out, layout.x, layout.y, layout.width, layout.height, settings);
          out.fillStyle = "#fff";
          out.fill();
          out.restore();
        }
        for (const stamp of layout.stamps) {
          const artX = stamp.x + stamp.inset;
          const artY = stamp.y + stamp.inset;
          if (settings.showArt !== false) drawPrintTile(out, source, artX, artY, stamp.artSize, stamp.artSize, settings);
        }
        if (!contentOnly && settings.showCutline !== false) {
          out.save();
          out.strokeStyle = "rgba(0,0,0,0.55)";
          out.lineWidth = Math.max(1, Math.round(settings.dpi / 300));
          drawStampWashiStripPath(out, layout.x, layout.y, layout.width, layout.height, settings);
          out.stroke();
          for (const [index, stamp] of layout.stamps.slice(1).entries()) {
            drawStampWashiSeam(out, stamp.x, layout.y, layout.height, settings, index % 2 === 1);
            out.stroke();
          }
          out.restore();
        }
      } else if (settings.mode === "sticker") {
        const stickers = new Map();
        const sources = settings.stickerSources || [source];
        for (let y = 0; y < settings.stickerRows; y++) for (let x = 0; x < settings.stickerCols; x++) {
          const px = stationery.stickerBackingMargin(settings) + x * (tilePixels + gapPixels);
          const py = stationery.stickerBackingMargin(settings) + y * (tilePixels + gapPixels);
          if (settings.showArt !== false) {
            const cell = sources[(y * settings.stickerCols + x) % sources.length];
            if (!stickers.has(cell)) stickers.set(cell, contentOnly ? scaledStickerLayerCanvas(cell, artPixels, bleedPixels, settings) : scaledStickerCanvas(cell, artPixels, bleedPixels, settings));
            out.drawImage(stickers.get(cell), px, py);
          }
        }
        if (!contentOnly && settings.showCutline !== false) drawPrintCutlinePreview(out, settings, output.width, output.height, source);
      } else if (products.isProduct(settings.mode)) {
        if (settings.showArt !== false) products.draw(out, source, settings, contentOnly);
      } else if (stationery.isStationery(settings.mode)) {
        if (settings.showArt !== false) stationery.drawStationery(out, source, settings, contentOnly);
      } else if (settings.mode === "memo") {
        const header = Math.min(artPixels, Math.round(output.height * 0.32));
        if (settings.showArt !== false) drawPrintTile(out, source, bleedPixels, bleedPixels, header, header, settings);
        if (!contentOnly) {
          out.strokeStyle = "rgba(0,0,0,0.28)";
          out.lineWidth = Math.max(1, Math.round(settings.dpi / 300));
          const lineGap = Math.max(18, Math.round(settings.dpi * 0.28));
          for (let y = bleedPixels + header + lineGap; y < output.height - bleedPixels; y += lineGap) {
            out.beginPath();
            out.moveTo(bleedPixels, y);
            out.lineTo(output.width - bleedPixels, y);
            out.stroke();
          }
        }
      }
      return output;
    }
    function drawTemplateImage(ctxTarget, template, width, height) {
      if (!template) return;
      ctxTarget.drawImage(template, 0, 0, width, height);
    }
    function drawCenteredPrintArt(ctxTarget, art, width, height, settings) {
      const margin = Math.round(settings.safe * settings.dpi);
      const fitW = Math.max(1, width - margin * 2);
      const fitH = Math.max(1, height - margin * 2);
      const scale = Math.min(fitW / art.width, fitH / art.height);
      const drawW = Math.max(1, Math.round(art.width * scale));
      const drawH = Math.max(1, Math.round(art.height * scale));
      const x = Math.floor((width - drawW) / 2);
      const y = Math.floor((height - drawH) / 2);
      ctxTarget.drawImage(art, x, y, drawW, drawH);
    }
    function drawPrintCutlinePreview(ctxTarget, settings, width, height, source = null) {
      ctxTarget.save();
      ctxTarget.strokeStyle = "rgba(255,0,180,0.72)";
      ctxTarget.lineWidth = Math.max(1, Math.round(settings.dpi / 300));
      ctxTarget.setLineDash([Math.max(4, Math.round(settings.dpi * 0.025)), Math.max(3, Math.round(settings.dpi * 0.018))]);
      if (settings.mode === "sticker") {
        if (source) {
          contours.draw(ctxTarget, contours.layout(source, settings));
          ctxTarget.restore();
          return;
        }
        const artPixels = Math.max(1, Math.round(settings.artWidth * settings.dpi));
        const bleedPixels = Math.round(settings.bleed * settings.dpi);
        const gapPixels = Math.round(settings.stickerGap * settings.dpi);
        const tilePixels = artPixels + bleedPixels * 2;
        for (let row = 0; row < settings.stickerRows; row++) for (let col = 0; col < settings.stickerCols; col++) {
          ctxTarget.strokeRect(col * (tilePixels + gapPixels) + 0.5, row * (tilePixels + gapPixels) + 0.5, tilePixels - 1, tilePixels - 1);
        }
      } else if (settings.mode === "tray") {
        products.drawTray(ctxTarget, settings);
      } else if (settings.mode === "stamp-washi") {
        const layout = stampWashiLayout(settings, width, height);
        drawStampWashiStripPath(ctxTarget, layout.x, layout.y, layout.width, layout.height, settings);
        ctxTarget.stroke();
        for (const [index, stamp] of layout.stamps.slice(1).entries()) {
          drawStampWashiSeam(ctxTarget, stamp.x, layout.y, layout.height, settings, index % 2 === 1);
          ctxTarget.stroke();
        }
      } else {
        ctxTarget.strokeRect(0.5, 0.5, width - 1, height - 1);
      }
      ctxTarget.restore();
    }
    function makePrintSheetCanvas(art, settings, includeGuide = false, transparentBackground = false) {
      const width = Math.max(1, Math.round(settings.pageWidth * settings.dpi));
      const height = Math.max(1, Math.round(settings.pageHeight * settings.dpi));
      const margin = Math.round(settings.pageMargin * settings.dpi);
      const output = document.createElement("canvas");
      stationery.checkSize(width, height);
      output.width = width;
      output.height = height;
      const out = output.getContext("2d");
      out.imageSmoothingEnabled = settings.resampleMode === "smooth";
      if (transparentBackground) out.clearRect(0, 0, width, height);
      else {
        out.fillStyle = "#fff";
        out.fillRect(0, 0, width, height);
      }
      const usableW = Math.max(1, width - margin * 2);
      const usableH = Math.max(1, height - margin * 2);
      const placements = stationery.sheetPlacements(art.width, art.height, settings);
      for (const { x, y } of placements) out.drawImage(art, x, y);
      const placed = placements.length;
      if (includeGuide) {
        out.save();
        out.strokeStyle = "rgba(0,0,0,0.45)";
        out.setLineDash([12, 8]);
        out.strokeRect(margin + 0.5, margin + 0.5, usableW - 1, usableH - 1);
        out.restore();
      }
      output.dataset.placedItems = String(placed);
      return output;
    }
    function makeCalibrationCanvas(settings) {
      const width = Math.max(1, Math.round(8.5 * settings.dpi));
      const height = Math.max(1, Math.round(11 * settings.dpi));
      const output = document.createElement("canvas");
      stationery.checkSize(width, height);
      output.width = width;
      output.height = height;
      const out = output.getContext("2d");
      out.fillStyle = "#fff";
      out.fillRect(0, 0, width, height);
      out.fillStyle = "#000";
      out.font = `${Math.max(12, Math.round(settings.dpi * 0.06))}px sans-serif`;
      out.fillText(`PixelBug calibration page - ${settings.dpi} DPI`, settings.dpi * 0.5, settings.dpi * 0.45);
      out.lineWidth = Math.max(1, Math.round(settings.dpi / 300));
      const startX = Math.round(settings.dpi * 0.5);
      const startY = Math.round(settings.dpi * 0.8);
      out.beginPath();
      out.moveTo(startX, startY);
      out.lineTo(startX + settings.dpi, startY);
      out.moveTo(startX, startY + settings.dpi * 0.2);
      out.lineTo(startX + Math.round(settings.dpi / 25.4 * 100), startY + settings.dpi * 0.2);
      out.stroke();
      out.fillText("1 inch", startX, startY - 8);
      out.fillText("100 mm", startX, startY + settings.dpi * 0.2 - 8);
      for (let i = 0; i <= 10; i++) {
        const x = startX + Math.round(i * settings.dpi / 10);
        out.beginPath();
        out.moveTo(x, startY - 10);
        out.lineTo(x, startY + 10);
        out.stroke();
      }
      const box = Math.round(settings.dpi);
      out.strokeRect(startX, startY + Math.round(settings.dpi * 0.55), box, box);
      out.fillText("This square should measure exactly 1 × 1 inch.", startX + box + 16, startY + Math.round(settings.dpi * 1.05));
      return output;
    }
    const api = Object.freeze({ makePrintArtCanvas, drawPrintCutlinePreview, makePrintSheetCanvas, makeCalibrationCanvas });
    return api;
  }
  const api = Object.freeze({ create });
  if (typeof globalThis !== "undefined") globalThis.PixelBugPrintComposition = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
