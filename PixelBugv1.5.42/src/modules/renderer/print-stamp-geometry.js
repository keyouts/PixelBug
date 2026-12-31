(() => {
  "use strict";
  function stampWashiLayout(settings, width, height) {
    const margin = Math.round(settings.safe * settings.dpi);
    const stripTop = Math.max(0, margin);
    const stripHeight = Math.max(1, height - margin * 2);
    const stampSize = stripHeight;
    const imageInset = stampWashiBorder(stampSize, settings.dpi);
    const artSize = Math.max(1, stampSize - imageInset * 2);
    const stamps = [];
    for (let x = 0; x < width; x += stampSize) {
      stamps.push({ x, y: stripTop, size: stampSize, inset: imageInset, artSize });
    }
    return { x: 0, y: stripTop, width, height: stripHeight, stampSize, stamps };
  }

  function stampWashiBorder(size, dpi) {
    return Math.max(8, Math.min(Math.round(size * 0.14), Math.round(dpi * 0.08)));
  }

  function stampWashiEdgeOptions(settings, length, stampSize = 0) {
    const requestedSpacing = Math.max(4, Math.round((settings.stampCurlSpacing || 0.06) * settings.dpi));
    const edgeDifference = Math.max(0, Math.min(1, settings.stampEdgeDifference ?? 0.5));
    const roundness = Math.max(0.35, Math.min(1.4, settings.stampRoundness ?? 0.85));
    const teeth = Math.max(4, Math.min(32, Math.round(settings.stampTeeth || 10)));
    const count = stampSize > 0 ? Math.max(1, Math.round(length / stampSize) * teeth) : Math.max(2, Math.round(length / requestedSpacing));
    const spacing = length / count;
    const maxDepth = Math.max(1, Math.floor(spacing * 0.42));
    const depth = Math.max(1, Math.min(Math.round((settings.stampCurlDepth || 0.028) * settings.dpi), maxDepth));
    return { spacing, depth, edgeDifference, roundness, teeth, count };
  }

  function stampWashiEdgePhase(options, index, mirrored = false) {
    const order = mirrored ? options.count - index - 1 : index;
    return (order % 2 === 0 ? 1 : -1) * options.depth * options.edgeDifference * 0.2;
  }

  function drawStampWashiHorizontalEdge(ctxTarget, x, y, width, options, side) {
    const top = side === "top";
    const sign = top ? 1 : -1;
    for (let i = 0; i < options.count; i++) {
      const sx = x + options.spacing * i;
      const ex = i === options.count - 1 ? x + width : x + options.spacing * (i + 1);
      const mx = (sx + ex) / 2;
      const depth = options.depth + stampWashiEdgePhase(options, i, !top);
      const handle = (ex - sx) * options.roundness * 0.28;
      ctxTarget.bezierCurveTo(sx + handle, y, mx - handle * 0.3, y + sign * depth, mx, y + sign * depth);
      ctxTarget.bezierCurveTo(mx + handle * 0.3, y + sign * depth, ex - handle, y, ex, y);
    }
  }

  function drawStampWashiVerticalDown(ctxTarget, x, y, height, options, side, mirrored = false) {
    const right = side === "right";
    const sign = right ? -1 : 1;
    for (let i = 0; i < options.count; i++) {
      const sy = y + options.spacing * i;
      const ey = i === options.count - 1 ? y + height : y + options.spacing * (i + 1);
      const my = (sy + ey) / 2;
      const depth = options.depth + stampWashiEdgePhase(options, i, mirrored);
      const handle = (ey - sy) * options.roundness * 0.28;
      ctxTarget.bezierCurveTo(x, sy + handle, x + sign * depth, my - handle * 0.3, x + sign * depth, my);
      ctxTarget.bezierCurveTo(x + sign * depth, my + handle * 0.3, x, ey - handle, x, ey);
    }
  }

  function drawStampWashiVerticalUp(ctxTarget, x, y, height, options, side, mirrored = false) {
    const right = side === "right";
    const sign = right ? -1 : 1;
    for (let i = options.count - 1; i >= 0; i--) {
      const sy = y + options.spacing * i;
      const ey = i === options.count - 1 ? y + height : y + options.spacing * (i + 1);
      const my = (sy + ey) / 2;
      const depth = options.depth + stampWashiEdgePhase(options, i, mirrored);
      const handle = (ey - sy) * options.roundness * 0.28;
      ctxTarget.bezierCurveTo(x, ey - handle, x + sign * depth, my + handle * 0.3, x + sign * depth, my);
      ctxTarget.bezierCurveTo(x + sign * depth, my - handle * 0.3, x, sy + handle, x, sy);
    }
  }

  function drawStampWashiSeamEdge(ctxTarget, x, y, height, options, mirrored = false) {
    ctxTarget.moveTo(x, y);
    for (let i = 0; i < options.count; i++) {
      const sy = y + options.spacing * i;
      const ey = i === options.count - 1 ? y + height : y + options.spacing * (i + 1);
      const my = (sy + ey) / 2;
      const leftBite = i % 2 === 0;
      const direction = mirrored ? !leftBite : leftBite;
      const depth = options.depth + stampWashiEdgePhase(options, i, mirrored);
      const handle = (ey - sy) * options.roundness * 0.28;
      ctxTarget.bezierCurveTo(x, sy + handle, x + (direction ? -depth : depth), my - handle * 0.3, x + (direction ? -depth : depth), my);
      ctxTarget.bezierCurveTo(x + (direction ? -depth : depth), my + handle * 0.3, x, ey - handle, x, ey);
    }
  }

  function drawStampWashiStripPath(ctxTarget, x, y, width, height, options) {
    const stampSize = height;
    const horizontal = stampWashiEdgeOptions(options, width, stampSize);
    const vertical = stampWashiEdgeOptions(options, height, stampSize);
    const mirrorRight = options.stampMirrorVertical !== false;
    ctxTarget.beginPath();
    ctxTarget.moveTo(x, y);
    drawStampWashiHorizontalEdge(ctxTarget, x, y, width, horizontal, "top");
    drawStampWashiVerticalDown(ctxTarget, x + width, y, height, vertical, "right", mirrorRight);
    for (let i = horizontal.count - 1; i >= 0; i--) {
      const sx = x + horizontal.spacing * i;
      const ex = i === horizontal.count - 1 ? x + width : x + horizontal.spacing * (i + 1);
      const mx = (sx + ex) / 2;
      const depth = horizontal.depth + stampWashiEdgePhase(horizontal, i, true);
      const handle = (ex - sx) * horizontal.roundness * 0.28;
      ctxTarget.bezierCurveTo(ex - handle, y + height, mx + handle * 0.3, y + height - depth, mx, y + height - depth);
      ctxTarget.bezierCurveTo(mx - handle * 0.3, y + height - depth, sx + handle, y + height, sx, y + height);
    }
    drawStampWashiVerticalUp(ctxTarget, x, y, height, vertical, "left", false);
    ctxTarget.closePath();
  }

  function drawStampWashiSeam(ctxTarget, x, y, height, options, mirrored = false) {
    const vertical = stampWashiEdgeOptions(options, height, height);
    ctxTarget.beginPath();
    drawStampWashiSeamEdge(ctxTarget, x, y, height, vertical, mirrored);
  }

  function svgMove(parts, x, y) {
    parts.push(`M${x.toFixed(2)} ${y.toFixed(2)}`);
  }

  function svgQuad(parts, cx, cy, x, y) {
    parts.push(`Q${cx.toFixed(2)} ${cy.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)}`);
  }

  function svgCubic(parts, c1x, c1y, c2x, c2y, x, y) {
    parts.push(`C${c1x.toFixed(2)} ${c1y.toFixed(2)} ${c2x.toFixed(2)} ${c2y.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)}`);
  }

  function stampWashiStripSVGPath(x, y, width, height, options) {
    const stampSize = height;
    const horizontal = stampWashiEdgeOptions(options, width, stampSize);
    const vertical = stampWashiEdgeOptions(options, height, stampSize);
    const mirrorRight = options.stampMirrorVertical !== false;
    const parts = [];
    svgMove(parts, x, y);
    for (let i = 0; i < horizontal.count; i++) {
      const sx = x + horizontal.spacing * i;
      const ex = i === horizontal.count - 1 ? x + width : x + horizontal.spacing * (i + 1);
      const mx = (sx + ex) / 2;
      const depth = horizontal.depth + stampWashiEdgePhase(horizontal, i, false);
      const handle = (ex - sx) * horizontal.roundness * 0.28;
      svgCubic(parts, sx + handle, y, mx - handle * 0.3, y + depth, mx, y + depth);
      svgCubic(parts, mx + handle * 0.3, y + depth, ex - handle, y, ex, y);
    }
    for (let i = 0; i < vertical.count; i++) {
      const sy = y + vertical.spacing * i;
      const ey = i === vertical.count - 1 ? y + height : y + vertical.spacing * (i + 1);
      const my = (sy + ey) / 2;
      const depth = vertical.depth + stampWashiEdgePhase(vertical, i, mirrorRight);
      const handle = (ey - sy) * vertical.roundness * 0.28;
      svgCubic(parts, x + width, sy + handle, x + width - depth, my - handle * 0.3, x + width - depth, my);
      svgCubic(parts, x + width - depth, my + handle * 0.3, x + width, ey - handle, x + width, ey);
    }
    for (let i = horizontal.count - 1; i >= 0; i--) {
      const sx = x + horizontal.spacing * i;
      const ex = i === horizontal.count - 1 ? x + width : x + horizontal.spacing * (i + 1);
      const mx = (sx + ex) / 2;
      const depth = horizontal.depth + stampWashiEdgePhase(horizontal, i, true);
      const handle = (ex - sx) * horizontal.roundness * 0.28;
      svgCubic(parts, ex - handle, y + height, mx + handle * 0.3, y + height - depth, mx, y + height - depth);
      svgCubic(parts, mx - handle * 0.3, y + height - depth, sx + handle, y + height, sx, y + height);
    }
    for (let i = vertical.count - 1; i >= 0; i--) {
      const sy = y + vertical.spacing * i;
      const ey = i === vertical.count - 1 ? y + height : y + vertical.spacing * (i + 1);
      const my = (sy + ey) / 2;
      const depth = vertical.depth + stampWashiEdgePhase(vertical, i, false);
      const handle = (ey - sy) * vertical.roundness * 0.28;
      svgCubic(parts, x, ey - handle, x + depth, my + handle * 0.3, x + depth, my);
      svgCubic(parts, x + depth, my - handle * 0.3, x, sy + handle, x, sy);
    }
    parts.push("Z");
    return parts.join(" ");
  }

  function stampWashiSeamSVGPath(x, y, height, options, mirrored = false) {
    const vertical = stampWashiEdgeOptions(options, height, height);
    const parts = [];
    svgMove(parts, x, y);
    for (let i = 0; i < vertical.count; i++) {
      const sy = y + vertical.spacing * i;
      const ey = i === vertical.count - 1 ? y + height : y + vertical.spacing * (i + 1);
      const my = (sy + ey) / 2;
      const leftBite = i % 2 === 0;
      const direction = mirrored ? !leftBite : leftBite;
      const depth = vertical.depth + stampWashiEdgePhase(vertical, i, mirrored);
      const handle = (ey - sy) * vertical.roundness * 0.28;
      svgCubic(parts, x, sy + handle, x + (direction ? -depth : depth), my - handle * 0.3, x + (direction ? -depth : depth), my);
      svgCubic(parts, x + (direction ? -depth : depth), my + handle * 0.3, x, ey - handle, x, ey);
    }
    return parts.join(" ");
  }

  function makeStampWashiCutlineSVG(settings) {
    const widthPx = Math.max(1, Math.round(settings.stripWidth * settings.dpi));
    const heightPx = Math.max(1, Math.round(settings.stripHeight * settings.dpi));
    const layout = stampWashiLayout(settings, widthPx, heightPx);
    const paths = [stampWashiStripSVGPath(layout.x, layout.y, layout.width, layout.height, settings)];
    for (const [index, stamp] of layout.stamps.slice(1).entries()) {
      paths.push(stampWashiSeamSVGPath(stamp.x, layout.y, layout.height, settings, index % 2 === 1));
    }
    const widthIn = (widthPx / settings.dpi).toFixed(3);
    const heightIn = (heightPx / settings.dpi).toFixed(3);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${widthIn}in" height="${heightIn}in" viewBox="0 0 ${widthPx} ${heightPx}"><path d="${paths.join(" ")}" fill="none" stroke="#ff00ff" stroke-width="1" vector-effect="non-scaling-stroke"/></svg>`;
  }
  const api = Object.freeze({ stampWashiLayout, drawStampWashiStripPath, drawStampWashiSeam, makeStampWashiCutlineSVG });
  if (typeof globalThis !== "undefined") globalThis.PixelBugPrintStampGeometry = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
