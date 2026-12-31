"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { EventEmitter } = require("node:events");

const main = path.join(__dirname, "../src/main");
const load = (file, overrides = {}, globals = {}) => {
  const module = { exports: {} };
  const relativeRequire = require("node:module").createRequire(path.join(main, file));
  vm.runInNewContext(fs.readFileSync(path.join(main, file), "utf8"), {
    module, __dirname: main, require: name => Object.hasOwn(overrides, name) ? overrides[name] : relativeRequire(name), URL, Response, Headers, clearTimeout, setTimeout, ...globals
  });
  return module.exports;
};

function protocol() {
  return { handlers: new Map(), handle(scheme, handler) { this.handlers.set(scheme, handler); } };
}

// Resource boundaries
test("editor and mod protocols serve only their own local resource origins", async () => {
  const editorProtocol = protocol(), isolatedProtocol = protocol();
  const fetched = [];
  const electron = { protocol: editorProtocol, net: { fetch: async url => { fetched.push(url); return new Response("local content"); } } };
  const api = load("app-protocol.js", { electron });
  api.registerHandler(path.resolve(main, ".."));
  api.registerHandler(path.resolve(main, ".."), isolatedProtocol, api.MOD_HOST);
  const request = (which, url, method = "GET") => which.handlers.get("pixelbug")({ url, method });
  const mainPage = await request(editorProtocol, api.APP_URL);
  assert.equal(mainPage.status, 200);
  assert.equal(mainPage.headers.get("x-content-type-options"), "nosniff");
  assert.equal(mainPage.headers.get("content-security-policy"), "frame-ancestors 'none'");
  assert.match(mainPage.headers.get("content-type"), /^text\/html/);
  const script = await request(isolatedProtocol, "pixelbug://mod/mod-runner.js");
  assert.equal(script.status, 200);
  assert.match(script.headers.get("content-type"), /^text\/javascript/);
  for (const [which, url] of [[editorProtocol, api.MOD_URL], [isolatedProtocol, api.APP_URL], [isolatedProtocol, "pixelbug://mod/modules/project-guard.js"], [editorProtocol, "pixelbug://app/modules/private.json"], [editorProtocol, "pixelbug://app/modules/a%5cb.js"], [editorProtocol, "pixelbug://user@app/index.html"], [editorProtocol, "https://app/index.html"]]) {
    assert.equal((await request(which, url)).status, 404);
  }
  assert.equal((await request(editorProtocol, api.APP_URL, "POST")).status, 405);
  assert.equal(fetched.length, 2);
  assert.ok(fetched.every(url => url.startsWith("file:")));
});

// Session setup
test("mod runner registers its protocol in the exact isolated window session", async () => {
  const runnerProtocol = protocol();
  const partitionSession = {
    protocol: runnerProtocol, setPermissionRequestHandler() {}, setPermissionCheckHandler() {},
    on() {}, webRequest: { onBeforeRequest() {} }
  };
  let registration, partition, options, loaded;
  class Window extends EventEmitter {
    constructor(value) {
      super(); options = value;
      this.webContents = new EventEmitter();
      this.webContents.id = 9;
      this.webContents.setWindowOpenHandler = () => {};
    }
    async loadURL(url) { assert.equal(registration.protocol, runnerProtocol); loaded = url; }
    isDestroyed() { return false; }
    destroy() {}
  }
  const api = load("mod-runner-manager.js", {
    electron: { BrowserWindow: Window, session: { fromPartition(name) { partition = name; return partitionSession; } } },
    "./app-protocol": { MOD_HOST: "mod", registerHandler(root, protocol, host) { registration = { root, protocol, host }; } }
  });
  const manager = new api.ModRunnerManager({ on() {} }, "pixelbug://mod/runner.html");
  await manager.create({ id: 1 }, "brush", "return color;");
  assert.equal(registration.host, "mod");
  assert.equal(registration.root, path.resolve(main, ".."));
  assert.equal(options.webPreferences.partition, partition);
  assert.equal(options.webPreferences.contextIsolation, true);
  assert.equal(options.webPreferences.sandbox, true);
  assert.equal(options.webPreferences.nodeIntegration, false);
  assert.equal(loaded, "pixelbug://mod/runner.html");
});
