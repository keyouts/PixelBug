(() => {
  "use strict";
  function create({ composition, stationery }) {
    const { makePrintArtCanvas, makePrintSheetCanvas, drawPrintCutlinePreview } = composition;
    const printUsesSheet = settings => settings.pageSize && settings.pageSize !== "none";
    function makePrintLayerCutlineCanvas(settings, source) {
      if (!["sticker", "stamp-washi", "tray"].includes(settings.mode)) return null;
      let output = makePrintArtCanvas({ ...settings, showArt: false, showCutline: false }, true, source, true);
      drawPrintCutlinePreview(output.getContext("2d"), settings, output.width, output.height, source);
      if (printUsesSheet(settings)) output = makePrintSheetCanvas(output, settings, false, true);
      return output;
    }
    function makePrintLayerDocument(settings, source, printTemplateImage, printImportedLayers) {
      const artSize = stationery.dimensions(settings);
      const pageSize = printUsesSheet(settings) ? { width: Math.max(1, Math.round(settings.pageWidth * settings.dpi)), height: Math.max(1, Math.round(settings.pageHeight * settings.dpi)) } : printTemplateImage && settings.templateSize ? { width: printTemplateImage.naturalWidth || printTemplateImage.width, height: printTemplateImage.naturalHeight || printTemplateImage.height } : artSize;
      stationery.checkBudget(artSize, pageSize, printImportedLayers.length, settings.showCutline && ["sticker", "stamp-washi", "tray"].includes(settings.mode));
      const art = makePrintArtCanvas({ ...settings, showCutline: false }, true, source);
      let artworkSource = art;
      let width = art.width;
      let height = art.height;
      let artworkBounds = { x: 0, y: 0, width: art.width, height: art.height };
      let placedItems = "";
      if (printUsesSheet(settings)) {
        artworkSource = makePrintSheetCanvas(art, settings, false, true);
        width = artworkSource.width;
        height = artworkSource.height;
        artworkBounds = { x: 0, y: 0, width, height };
        placedItems = artworkSource.dataset.placedItems || "";
      } else if (printTemplateImage && settings.templateSize) {
        width = Math.max(1, printTemplateImage.naturalWidth || printTemplateImage.width);
        height = Math.max(1, printTemplateImage.naturalHeight || printTemplateImage.height);
        const margin = Math.round(settings.safe * settings.dpi);
        const fitW = Math.max(1, width - margin * 2);
        const fitH = Math.max(1, height - margin * 2);
        const scale = Math.min(fitW / art.width, fitH / art.height);
        const drawW = Math.max(1, Math.round(art.width * scale));
        const drawH = Math.max(1, Math.round(art.height * scale));
        artworkBounds = { x: Math.floor((width - drawW) / 2), y: Math.floor((height - drawH) / 2), width: drawW, height: drawH };
      }
      const layers = {
        artwork: { source: artworkSource, bounds: artworkBounds, blendMode: "source-over" },
        template: printTemplateImage ? { source: printTemplateImage, bounds: { x: 0, y: 0, width: Math.max(1, width), height: Math.max(1, height) }, blendMode: "source-over" } : null
      };
      const importSettings = { ...settings, stickerSources: undefined, showArt: true, showCutline: false };
      printImportedLayers.forEach(item => {
        let source = makePrintArtCanvas(importSettings, true, item.source, true);
        if (printUsesSheet(settings)) source = makePrintSheetCanvas(source, importSettings, false, true);
        layers[item.id] = { source, bounds: { ...artworkBounds }, blendMode: item.blendMode };
      });
      return {
        width: Math.max(1, width),
        height: Math.max(1, height),
        placedItems,
        settings,
        layers,
        cutline: settings.showCutline ? makePrintLayerCutlineCanvas(settings, source) : null
      };
    }
    return Object.freeze({ makePrintLayerDocument });
  }
  const api = Object.freeze({ create });
  if (typeof globalThis !== "undefined") globalThis.PixelBugPrintDocument = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
