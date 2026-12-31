const {
  syncPixelTextScale, updatePixelTextLabel, stampPixelText
} = (() => {
  // Text tool
  const PIXEL_FONT = {
    "A":["01110","10001","10001","11111","10001","10001","10001"],"B":["11110","10001","10001","11110","10001","10001","11110"],"C":["01111","10000","10000","10000","10000","10000","01111"],"D":["11110","10001","10001","10001","10001","10001","11110"],"E":["11111","10000","10000","11110","10000","10000","11111"],"F":["11111","10000","10000","11110","10000","10000","10000"],
    "G":["01111","10000","10000","10011","10001","10001","01111"],"H":["10001","10001","10001","11111","10001","10001","10001"],"I":["11111","00100","00100","00100","00100","00100","11111"],"J":["00111","00010","00010","00010","10010","10010","01100"],"K":["10001","10010","10100","11000","10100","10010","10001"],"L":["10000","10000","10000","10000","10000","10000","11111"],
    "M":["10001","11011","10101","10101","10001","10001","10001"],"N":["10001","11001","10101","10011","10001","10001","10001"],"O":["01110","10001","10001","10001","10001","10001","01110"],"P":["11110","10001","10001","11110","10000","10000","10000"],"Q":["01110","10001","10001","10001","10101","10010","01101"],"R":["11110","10001","10001","11110","10100","10010","10001"],
    "S":["01111","10000","10000","01110","00001","00001","11110"],"T":["11111","00100","00100","00100","00100","00100","00100"],"U":["10001","10001","10001","10001","10001","10001","01110"],"V":["10001","10001","10001","10001","01010","01010","00100"],"W":["10001","10001","10001","10101","10101","11011","10001"],"X":["10001","01010","00100","00100","00100","01010","10001"],
    "Y":["10001","01010","00100","00100","00100","00100","00100"],"Z":["11111","00001","00010","00100","01000","10000","11111"],"0":["01110","10001","10011","10101","11001","10001","01110"],"1":["00100","01100","00100","00100","00100","00100","01110"],"2":["01110","10001","00001","00010","00100","01000","11111"],"3":["11110","00001","00001","01110","00001","00001","11110"],
    "4":["00010","00110","01010","10010","11111","00010","00010"],"5":["11111","10000","10000","11110","00001","00001","11110"],"6":["01110","10000","10000","11110","10001","10001","01110"],"7":["11111","00001","00010","00100","01000","01000","01000"],"8":["01110","10001","10001","01110","10001","10001","01110"],"9":["01110","10001","10001","01111","00001","00001","01110"],
    " ":["00000","00000","00000","00000","00000","00000","00000"],".":["00000","00000","00000","00000","00000","01100","01100"],",":["00000","00000","00000","00000","00000","01100","01000"],"!":["00100","00100","00100","00100","00100","00000","00100"],"?":["01110","10001","00001","00010","00100","00000","00100"],"-":["00000","00000","00000","11111","00000","00000","00000"],"_":["00000","00000","00000","00000","00000","00000","11111"],":":["00000","01100","01100","00000","01100","01100","00000"]
  };
  const PIXEL_FONT_TINY = {
    "A":["010","101","111","101","101"],"B":["110","101","110","101","110"],"C":["011","100","100","100","011"],"D":["110","101","101","101","110"],"E":["111","100","110","100","111"],"F":["111","100","110","100","100"],
    "G":["011","100","101","101","011"],"H":["101","101","111","101","101"],"I":["111","010","010","010","111"],"J":["001","001","001","101","010"],"K":["101","101","110","101","101"],"L":["100","100","100","100","111"],
    "M":["101","111","111","101","101"],"N":["101","111","111","111","101"],"O":["010","101","101","101","010"],"P":["110","101","110","100","100"],"Q":["010","101","101","111","011"],"R":["110","101","110","101","101"],
    "S":["011","100","010","001","110"],"T":["111","010","010","010","010"],"U":["101","101","101","101","111"],"V":["101","101","101","101","010"],"W":["101","101","111","111","101"],"X":["101","101","010","101","101"],
    "Y":["101","101","010","010","010"],"Z":["111","001","010","100","111"],"0":["111","101","101","101","111"],"1":["010","110","010","010","111"],"2":["110","001","010","100","111"],"3":["110","001","010","001","110"],
    "4":["101","101","111","001","001"],"5":["111","100","110","001","110"],"6":["011","100","110","101","010"],"7":["111","001","010","010","010"],"8":["010","101","010","101","010"],"9":["010","101","011","001","110"],
    " ":["000","000","000","000","000"],".":["000","000","000","000","010"],",":["000","000","000","010","100"],"!":["010","010","010","000","010"],"?":["110","001","010","000","010"],"-":["000","000","111","000","000"],"_":["000","000","000","000","111"],":":["000","010","000","010","000"]
  };
  function pixelTextFootprint(text, setting) {
    const length = Array.from(text || "").length;
    return {
      width: length ? ((length - 1) * setting.advance + setting.glyphWidth) * setting.scale : 0,
      height: setting.glyphHeight * setting.scale
    };
  }
  function pixelTextWrapLines(text, setting, availableWidth) {
    const width = Math.max(1, Number(availableWidth) || 1);
    const words = String(text || "").trim().split(/\s+/).filter(Boolean);
    const lines = [];
    let line = "";
    const pushLine = () => { if (line) lines.push(line); line = ""; };
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (pixelTextFootprint(candidate, setting).width <= width) { line = candidate; continue; }
      pushLine();
      let segment = "";
      for (const ch of word) {
        const next = segment + ch;
        if (segment && pixelTextFootprint(next, setting).width > width) { lines.push(segment); segment = ch; }
        else segment = next;
      }
      line = segment;
    }
    pushLine();
    return lines.length ? lines : [""];
  }
  function pixelTextLayout(text, setting, availableWidth = projectWidth()) {
    const lines = setting.wrap ? pixelTextWrapLines(text, setting, availableWidth) : [String(text || "")];
    return {
      lines,
      width: Math.max(0, ...lines.map(line => pixelTextFootprint(line, setting).width)),
      height: lines.length * setting.glyphHeight * setting.scale
    };
  }
  function pixelTextFixedSetting(value, wrap = false) {
    const scale = Math.max(1, Math.min(8, Math.round(Number(value) || 1)));
    return { font: PIXEL_FONT, scale, glyphWidth: 5, glyphHeight: 7, advance: 6, label: `${scale}×`, wrap };
  }
  function pixelTextTinySetting(wrap = false) {
    return { font: PIXEL_FONT_TINY, scale: 1, glyphWidth: 3, glyphHeight: 5, advance: 4, label: "Tiny", wrap };
  }
  function pixelTextAutoSetting(text, availableWidth = projectWidth(), availableHeight = projectHeight()) {
    const width = Math.max(1, Number(availableWidth) || 1);
    const height = Math.max(1, Number(availableHeight) || 1);
    for (let scale = 8; scale >= 1; scale--) {
      const setting = pixelTextFixedSetting(scale, true);
      const layout = pixelTextLayout(text, setting, width);
      if (layout.width <= width && layout.height <= height) return setting;
    }
    return pixelTextTinySetting(true);
  }
  function pixelTextSetting(text, availableWidth = projectWidth(), availableHeight = projectHeight()) {
    const value = Math.max(0, Math.round(Number(pixelTextScaleInput?.value) || 0));
    return value === 0 ? pixelTextAutoSetting(text, availableWidth, availableHeight) : pixelTextFixedSetting(value);
  }
  function pixelTextScaleLimit() {
    return Math.max(1, Math.min(8, Math.floor(projectWidth() / 5), Math.floor(projectHeight() / 7)));
  }
  function syncPixelTextScale() {
    if (!pixelTextScaleInput) return;
    const maximum = pixelTextScaleLimit();
    pixelTextScaleInput.max = String(maximum);
    const value = Math.max(0, Math.min(maximum, Math.round(Number(pixelTextScaleInput.value) || 0)));
    pixelTextScaleInput.value = String(value);
    updatePixelTextLabel();
  }
  function updatePixelTextLabel() {
    if (!pixelTextScaleInput || !pixelTextScaleOutput) return;
    const text = (pixelTextInput?.value || "").toUpperCase();
    const automatic = Number(pixelTextScaleInput.value) === 0;
    if (!text.trim()) {
      const label = `${automatic ? "Auto" : `${pixelTextScaleInput.value}×`} · Enter text`;
      pixelTextScaleOutput.textContent = label;
      pixelTextScaleInput.setAttribute("aria-valuetext", label);
      return;
    }
    const setting = pixelTextSetting(text);
    const layout = pixelTextLayout(text, setting);
    const fits = layout.width <= projectWidth() && layout.height <= projectHeight();
    const prefix = automatic ? `Auto · ${setting.label}` : setting.label;
    const label = `${prefix} · ${layout.width} × ${layout.height} px${fits ? "" : " · clips"}`;
    pixelTextScaleOutput.textContent = label;
    pixelTextScaleInput.setAttribute("aria-valuetext", label);
  }
  function stampPixelText(x, y) {
    const text = (pixelTextInput?.value || "").toUpperCase();
    if (!text.trim()) return setStatus("Enter text before stamping.");
    const availableWidth = projectWidth() - x;
    const availableHeight = projectHeight() - y;
    const setting = pixelTextSetting(text, availableWidth, availableHeight);
    const layout = pixelTextLayout(text, setting, availableWidth);
    layout.lines.forEach((line, lineIndex) => {
      let cursor = x;
      const lineY = y + lineIndex * setting.glyphHeight * setting.scale;
      for (const ch of line) {
        const glyph = setting.font[ch] || setting.font["?"];
        for (let gy = 0; gy < glyph.length; gy++) for (let gx = 0; gx < glyph[gy].length; gx++) {
          if (glyph[gy][gx] !== "1") continue;
          for (let sy = 0; sy < setting.scale; sy++) for (let sx = 0; sx < setting.scale; sx++) {
            const px = cursor + gx * setting.scale + sx;
            const py = lineY + gy * setting.scale + sy;
            paintPixel(px, py, color, layer().pixels);
          }
        }
        cursor += setting.advance * setting.scale;
      }
    });
    setStatus(`Pixel text stamped at ${setting.label} size.`);
  }

  return {
    syncPixelTextScale, updatePixelTextLabel, stampPixelText
  };
})();
