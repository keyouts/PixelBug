(() => {
  "use strict";
  // Settings normalization
  function cleanPrintNumber(input, fallback, min, max) {
    const value = input.value.trim() === "" ? fallback : Number(input.value);
    if (!Number.isFinite(value)) return fallback;
    return Math.max(min, Math.min(max, value));
  }

  function printSettings($) {
    const dpi = Math.round(cleanPrintNumber($('#print-dpi'), 300, 72, 1200));
    const artWidth = cleanPrintNumber($('#print-width'), 2, 0.1, 60);
    const bleed = cleanPrintNumber($('#print-bleed'), 0.125, 0, 1);
    const safe = cleanPrintNumber($('#print-safe'), 0.125, 0, 1);
    const stripWidth = cleanPrintNumber($('#print-strip-width'), 10, 1, 120);
    const stripHeight = cleanPrintNumber($('#print-strip-height'), 0.6, 0.1, 6);
    const stickerCols = Math.round(cleanPrintNumber($('#print-sticker-cols'), 3, 1, 12));
    const stickerRows = Math.round(cleanPrintNumber($('#print-sticker-rows'), 3, 1, 12));
    const stickerGap = cleanPrintNumber($('#print-sticker-gap'), 0.2, 0, 2);
    const memoHeight = cleanPrintNumber($('#print-memo-height'), 4, 1, 14);
    const stampCurlSpacing = cleanPrintNumber($('#print-stamp-curl-spacing'), 0.06, 0.02, 0.3);
    const stampCurlDepth = cleanPrintNumber($('#print-stamp-curl-depth'), 0.028, 0.005, 0.15);
    const stampEdgeDifference = cleanPrintNumber($('#print-stamp-edge-difference'), 0.5, 0, 1);
    const stampTeeth = Math.round(cleanPrintNumber($('#print-stamp-teeth'), 10, 4, 32));
    const stampRoundness = cleanPrintNumber($('#print-stamp-roundness'), 0.85, 0.35, 1.4);
    const stampMirrorVertical = !!$('#print-stamp-mirror-vertical')?.checked;
    const pageSize = $('#print-page-size')?.value || "none";
    const pagePreset = pageSize === "letter" ? [8.5, 11] : pageSize === "a4" ? [8.27, 11.69] : null;
    const pageWidth = pagePreset ? pagePreset[0] : cleanPrintNumber($('#print-page-width'), 8.5, 1, 60);
    const pageHeight = pagePreset ? pagePreset[1] : cleanPrintNumber($('#print-page-height'), 11, 1, 60);
    const pageMargin = cleanPrintNumber($('#print-page-margin'), 0.25, 0, 2);
    const resampleMode = $('#print-resample-mode')?.value || "crisp";
    const showArt = $('#print-show-art')?.checked !== false;
    const showGuides = $('#print-show-guides')?.checked !== false;
    const showCutline = $('#print-show-cutline')?.checked !== false;
    return { stickerFrames: $("#print-sticker-frames").value, stickerFinish: $("#print-sticker-finish").value, productWidth: cleanPrintNumber($("#print-product-width"),2,.25,12), productDepth: cleanPrintNumber($("#print-product-depth"),2,.25,12), productHeight: cleanPrintNumber($("#print-product-height"),.5,.1,6), miniScale: $("#print-mini-scale").value, miniWidth: cleanPrintNumber($("#print-mini-width"),48,1,240), miniHeight: cleanPrintNumber($("#print-mini-height"),36,1,240), patternStyle: $("#print-pattern-style").value, patternCols: Math.round(cleanPrintNumber($("#print-pattern-cols"), 3, 1, 12)), patternRows: Math.round(cleanPrintNumber($("#print-pattern-rows"), 3, 1, 12)), stickerCutline: $("#print-sticker-cutline").value, dpi, artWidth, bleed, safe, stripWidth, stripHeight, stickerCols, stickerRows, stickerGap, memoHeight, stampCurlSpacing, stampCurlDepth, stampEdgeDifference, stampTeeth, stampRoundness, stampMirrorVertical, pageSize, pageWidth, pageHeight, pageMargin, resampleMode, showArt, showGuides, showCutline, mode: $('#print-repeat').value, templateSize: !!$('#print-template-size')?.checked, templatePlacement: $('#print-template-placement')?.value || "guide" };
  }

  function printUsesSheet(settings) {
    return settings.pageSize && settings.pageSize !== "none";
  }

  function sourcePrintDpi(settings, sourceCanvas) {
    return Math.round(sourceCanvas.width / Math.max(0.01, settings.artWidth));
  }

  function printWarnings(settings, output, sourceCanvas) {
    const warnings = [];
    const effectiveDpi = sourcePrintDpi(settings, sourceCanvas);
    if (effectiveDpi < 300 && settings.resampleMode === "smooth") warnings.push(`source art is ${effectiveDpi} DPI at this size`);
    if (settings.bleed < 0.0625 && ["single", "sticker"].includes(settings.mode)) warnings.push("bleed is under 1/16 in");
    if (output.width > 12000 || output.height > 12000) warnings.push("large export may save slowly");
    return warnings;
  }

  // Field visibility
  function updatePrintFields($, stationery) {
    const mode = $('#print-repeat').value;
    const usesWashi = mode === "washi" || mode === "stamp-washi";
    $('#print-washi-fields').hidden = !usesWashi;
    $("#print-pattern-fields").hidden = !["tile", "washi"].includes(mode);
    $("#print-pattern-grid").hidden = mode !== "tile";
    const patternStyle = $("#print-pattern-style");
    for (const option of patternStyle.options) option.disabled = mode === "washi" && ["half-drop", "brick"].includes(option.value);
    if (patternStyle.selectedOptions[0]?.disabled) patternStyle.value = "straight";
    $("#print-stationery-help").hidden = !stationery.isStationery(mode);
    $('#print-sticker-fields').hidden = mode !== "sticker";
    $('#print-memo-fields').hidden = mode !== "memo";
    const hasCutline = ["sticker", "stamp-washi", "tray"].includes(mode);
    $("#print-product-fields").hidden = mode !== "tray";
    $("#print-mini-fields").hidden = !["mini-wallpaper", "mini-rug"].includes(mode);
    $('#export-cutline-btn').hidden = !hasCutline;
    if ($('#print-show-cutline')) $('#print-show-cutline').disabled = !hasCutline;
    const locked = $('#print-page-size') && ["letter", "a4"].includes($('#print-page-size').value);
    if ($('#print-page-width')) $('#print-page-width').disabled = !!locked;
    if ($('#print-page-height')) $('#print-page-height').disabled = !!locked;
  }
  const api = Object.freeze({printSettings,printUsesSheet,sourcePrintDpi,printWarnings,updatePrintFields});
  if (typeof globalThis !== "undefined") globalThis.PixelBugPrintSettings = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
