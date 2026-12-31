"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const print = require("../src/modules/renderer/print-workspace");
const scenes = require("../src/modules/play-scene-collection");

// Module boundaries
test("editor modules load once before startup with bounded source sizes", () => {
  const root = path.join(__dirname, "../src");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const folder = "modules/renderer/editor";
  const files = fs.readdirSync(path.join(root, folder)).filter(file => file.endsWith(".js"));
  for (const file of files) {
    const marker = `<script src="./${folder}/${file}"></script>`;
    assert.equal(html.split(marker).length, 2, file);
    assert.ok(html.indexOf(marker) < html.indexOf('<script src="./renderer.js">'), file);
    const source = fs.readFileSync(path.join(root, folder, file), "utf8");
    assert.ok(source.split("\n").length < 1200, file);
  }
});

// Layer geometry
test("edge alignment handles nonzero bounds, scale, flips and rotation without drifting", () => {
  const bounds = {x: 35, y: 18, width: 90, height: 25};
  for (const rotation of [0, 90, -45, 171]) {
    for (const edge of ["top", "right", "bottom", "left"]) {
      const layer = {rotation, x: 15, y: -7, scale: 1.7, flipX: true};
      const horizontal = edge === "left" || edge === "right";
      const axis = horizontal ? "x" : "y";
      const original = {...layer};
      assert.ok(print.align(layer, bounds, 300, 200, edge));
      const values = print.corners(bounds, layer).map(point => point[axis]);
      const error = ["top", "left"].includes(edge) ? Math.min(...values) : Math.max(...values) - (horizontal ? 300 : 200);
      assert.ok(Math.abs(error) < 1e-8);
      assert.deepEqual(layer, {...original, [axis]: layer[axis]});
      assert.equal(print.align(layer, bounds, 300, 200, edge), false);
    }
  }
  const layer = {x: 10, y: 20};
  assert.equal(print.align(layer, bounds, Infinity, 200, "top"), false);
  assert.equal(print.align(layer, bounds, 300, 200, "unknown"), false);
  assert.deepEqual(layer, {x: 10, y: 20});
});

// Scene identity
test("scene moves preserve links, snapshot before mutation and skip invalid history", () => {
  const first = {id: "a", props: [{targetSceneId: "b"}]};
  const second = {id: "b", props: [{targetSceneId: "a"}]};
  const pm = {activeSceneId: "b", scenes: [first, second]};
  const snapshots = [];
  const save = () => snapshots.push(pm.scenes.slice());
  for (const delta of [1, 0, -2, "1"]) assert.equal(scenes.moveActive(pm, delta, save), false);
  assert.ok(scenes.moveActive(pm, -1, save));
  assert.equal(pm.scenes[0], second);
  assert.equal(pm.activeSceneId, "b");
  assert.equal(pm.scenes[1].props[0].targetSceneId, "b");
  assert.deepEqual(snapshots, [[first, second]]);
  assert.equal(scenes.moveActive(pm, -1, save), false);
  assert.ok(scenes.moveActive(pm, 1, save));
  pm.activeSceneId = "missing";
  assert.equal(scenes.moveActive(pm, 1, save), false);
  assert.equal(snapshots.length, 2);
  assert.deepEqual(pm.scenes, [first, second]);
});

// Export versions
test("export metadata follows the application release", () => {
  const { version } = require("../package.json");
  const lock = require("../package-lock.json");
  assert.equal(lock.version, version);
  assert.equal(lock.packages[""].version, version);
  assert.equal(require("../src/modules/workflow-features").asepriteAtlas({}).meta.version, version);
  const source = file => fs.readFileSync(path.join(__dirname, "../src/modules/renderer", file), "utf8");
  assert.ok(source("export-workflow.js").includes(`app: "Pixel Bug", version: "${version}"`));
  for (const file of ["editor/voxel-animation.js", "editor/voxel-export.js"]) {
    const versions = [...source(file).matchAll(/appVersion:\s*"([^"]+)"/g)];
    assert.ok(versions.length, file);
    for (const match of versions) assert.equal(match[1], version, file);
  }
});
