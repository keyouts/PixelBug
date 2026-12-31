(() => {
  "use strict";
  function create({ document, PrintAppearance, stationery }) {
    function drawPrintImageLayer(ctxTarget, descriptor, layerState, smoothing, alpha = 1) {
      if (!descriptor?.source || !layerState?.visible) return;
      const bounds = descriptor.bounds;
      const scale = Math.max(0.1, Math.min(4, Number(layerState.scale) || 1));
      const rotation = (Number(layerState.rotation) || 0) * Math.PI / 180;
      const opacity = Math.max(0, Math.min(1, Number(layerState.opacity) || 0));
      const centerX = bounds.x + bounds.width / 2 + (Number(layerState.x) || 0);
      const centerY = bounds.y + bounds.height / 2 + (Number(layerState.y) || 0);
      ctxTarget.save();
      ctxTarget.globalCompositeOperation = PrintAppearance.blendMode(layerState.blendMode || descriptor.blendMode);
      if ("filter" in ctxTarget) ctxTarget.filter = PrintAppearance.filters(layerState);
      ctxTarget.translate(centerX, centerY);
      ctxTarget.rotate(rotation);
      ctxTarget.scale(scale * (layerState.flipX ? -1 : 1), scale * (layerState.flipY ? -1 : 1));
      ctxTarget.globalAlpha = opacity * alpha;
      ctxTarget.imageSmoothingEnabled = smoothing;
      ctxTarget.drawImage(descriptor.source, -bounds.width / 2, -bounds.height / 2, bounds.width, bounds.height);
      ctxTarget.restore();
    }
    function renderPrintLayerDocument(documentOut, includeGuide = false, printLayerOrder, printLayerState) {
      const output = document.createElement("canvas");
      stationery.checkSize(documentOut.width, documentOut.height);
      output.width = documentOut.width;
      output.height = documentOut.height;
      const out = output.getContext("2d");
      out.clearRect(0, 0, output.width, output.height);
      const settings = documentOut.settings;
      for (const id of printLayerOrder) {
        const layerState = printLayerState[id];
        if (!layerState?.visible) continue;
        if (id === "background") {
          out.save();
          out.globalAlpha = Math.max(0, Math.min(1, Number(layerState.opacity) || 0));
          out.fillStyle = "#fff";
          out.fillRect(0, 0, output.width, output.height);
          out.restore();
        } else if (id === "template" && documentOut.layers.template) {
          const guideOnly = settings.templatePlacement === "guide";
          if (!guideOnly || includeGuide) drawPrintImageLayer(out, documentOut.layers.template, layerState, false, guideOnly ? 0.45 : 1);
        } else if (documentOut.layers[id]) {
          drawPrintImageLayer(out, documentOut.layers[id], layerState, settings.resampleMode === "smooth");
        }
      }
      if (documentOut.placedItems) output.dataset.placedItems = documentOut.placedItems;
      return output;
    }
    const api = Object.freeze({ renderPrintLayerDocument });
    return api;
  }
  const api = Object.freeze({ create });
  if (typeof globalThis !== "undefined") globalThis.PixelBugPrintLayerCompositor = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
