const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "src/index.html"), "utf8");

// Screenreader guidance
test("terrain tools have nonvisual descriptions for critical actions", () => {
  for (const id of ["tile-repeat-preview-help", "tile-terrain-sensitivity-help", "tile-terrain-transfer-help"]) {
    assert.match(html, new RegExp(`class="sr-only" id="${id}"`));
    assert.match(html, new RegExp(`aria-describedby="${id}"`));
  }
  assert.match(html, /id="tile-terrain-import"[^>]+aria-describedby="tile-terrain-transfer-help"/);
  assert.match(html, /id="tile-terrain-transfer-mode"[^>]+aria-describedby="tile-terrain-transfer-help"/);
  assert.match(html, /id="tile-terrain-sensitivity"[^>]+aria-describedby="tile-terrain-sensitivity-help"/);
});

// Release metadata
test("package metadata uses the same release number", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  const lock = JSON.parse(fs.readFileSync(path.join(root, "package-lock.json"), "utf8"));
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
  assert.equal(lock.version, manifest.version);
  assert.equal(lock.packages[""].version, manifest.version);
});
