"use strict";

const { parentPort } = require("node:worker_threads");
parentPort.on("message", input => {
  const code = new Uint8Array(input)[0];
  if (code === 1) parentPort.postMessage({ ok: true, width: 1, height: 1, rgba: new ArrayBuffer(3) });
  else if (code === 2) parentPort.postMessage({ ok: true, width: 100000, height: 100000, rgba: new ArrayBuffer(4) });
  else if (code === 3) parentPort.postMessage({ ok: true, width: 1, height: 1, rgba: null });
  else parentPort.postMessage({ ok: true, width: 1, height: 1, rgba: new Uint8Array([0, 0, 0, 255]) });
});
