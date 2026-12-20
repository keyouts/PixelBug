"use strict";

const path = require("node:path");
const { Worker } = require("node:worker_threads");

const MAX_PSD_INPUT_BYTES = 128 * 1024 * 1024;
const PSD_DECODE_TIMEOUT_MS = 30000;
const MAX_ACTIVE_DECODES = 2;
let activeDecodes = 0;

function transferableBuffer(value) {
  if (value instanceof ArrayBuffer) return value;
  if (ArrayBuffer.isView(value)) return value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength);
  throw new Error("Invalid PSD data");
}

function decodePsdTemplateAsync(value, options = {}) {
  if (!(value instanceof ArrayBuffer) && !ArrayBuffer.isView(value)) return Promise.reject(new Error("Invalid PSD data"));
  if (!value.byteLength || value.byteLength > MAX_PSD_INPUT_BYTES) return Promise.reject(new Error("PSD file is too large"));
  if (activeDecodes >= MAX_ACTIVE_DECODES) return Promise.reject(new Error("Too many PSD decodes are already running."));
  const buffer = transferableBuffer(value);
  const workerPath = options.workerPath || path.join(__dirname, "psd-worker.js");
  const timeoutMs = Math.max(100, Number(options.timeoutMs) || PSD_DECODE_TIMEOUT_MS);
  activeDecodes++;
  return new Promise((resolve, reject) => {
    const worker = new Worker(workerPath);
    let settled = false;
    const finish = (error, result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.removeAllListeners();
      worker.terminate().catch(() => {}).then(() => {
        if (error) reject(error);
        else resolve(result);
      });
    };
    const timer = setTimeout(() => finish(new Error("PSD decoding timed out")), timeoutMs);
    worker.once("error", error => finish(error));
    worker.once("exit", () => finish(new Error("PSD decoding stopped unexpectedly")));
    worker.once("message", message => {
      if (!message?.ok) return finish(new Error(message?.error || "PSD decoding failed"));
      try {
        const width = Number(message.width), height = Number(message.height);
        if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1 || width > 16384 || height > 16384 || width * height > 25 * 1024 * 1024) throw new Error("Invalid PSD dimensions");
        if (!(message.rgba instanceof ArrayBuffer) && !ArrayBuffer.isView(message.rgba)) throw new Error("Invalid PSD pixel data");
        if (message.rgba.byteLength !== width * height * 4) throw new Error("Invalid PSD pixel data");
        const rgba = transferableBuffer(message.rgba);
        finish(null, { width, height, rgba });
      } catch (error) { finish(error); }
    });
    try { worker.postMessage(buffer, [buffer]); } catch (error) { finish(error); }
  }).finally(() => { activeDecodes--; });
}

module.exports = { MAX_PSD_INPUT_BYTES, PSD_DECODE_TIMEOUT_MS, decodePsdTemplateAsync };
