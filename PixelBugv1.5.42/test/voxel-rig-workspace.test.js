"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "../src");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const css = fs.readFileSync(path.join(root, "styles-workspaces.css"), "utf8");
const workspace = fs.readFileSync(path.join(root, "modules/voxel-workspaces.js"), "utf8");

// Workspace grouping
test("rigging and parts use one workspace with both original editors", () => {
  assert.match(html, /data-voxel-workspace-open="rigging"[^>]*>Rigging &amp; Parts<\/button>/);
  assert.doesNotMatch(html, /data-voxel-workspace-open="parts"/);
  assert.match(html, /data-voxel-workspace-source="parts"/);
  assert.match(html, /data-voxel-workspace-source="rigging"/);
  assert.match(workspace, /name === "rigging" \? \[source, sourceByName\.get\("parts"\)\]\.filter\(Boolean\)/);
  assert.match(workspace, /parkNodes\(nextSources, controlsHost\)/);
  assert.match(workspace, /restoreNodes\(activeSources\)/);
  assert.match(html, /id="voxel-mode-part-list"/);
  assert.match(html, /id="voxel-mode-bone-list"/);
  assert.match(html, /id="voxel-mode-weight-paint-btn"/);
});

// Library placement
test("rig pose library and frame capture live in rigging, not animation", () => {
  const rig = html.slice(html.indexOf('data-voxel-workspace-source="rigging"'), html.indexOf('data-voxel-workspace-source="animation"'));
  const animation = html.slice(html.indexOf('data-voxel-workspace-source="animation"'), html.indexOf('id="voxel-tool-workspace-overlay"'));
  assert.match(rig, /class="voxel-pose-library"/);
  assert.match(rig, /id="voxel-mode-pose-save-btn"/);
  assert.match(rig, /id="voxel-base-capture-btn"/);
  assert.match(rig, /id="voxel-base-capture-action"/);
  assert.doesNotMatch(animation, /id="voxel-mode-pose-name"/);
  assert.doesNotMatch(animation, /id="voxel-base-capture-btn"/);
  for (const id of ["voxel-mode-pose-name", "voxel-mode-pose-select", "voxel-base-capture-btn"]) {
    assert.equal((html.match(new RegExp(`id="${id}"`, "g")) || []).length, 1);
  }
});

// Viewport flow
test("rigging workspace scrolls with natural heights and an upper viewport", () => {
  assert.match(css, /data-active-workspace="rigging"\] \.voxel-workspace-body\s*\{[^}]*flex-direction: column;[^}]*overflow-y: auto;/);
  assert.match(css, /data-active-workspace="rigging"\] #voxel-workspace-preview-host \.voxel-mode-stage\s*\{[^}]*order: -1;[^}]*max-height: none;/);
  assert.match(css, /data-active-workspace="rigging"\] \.voxel-workspace-controls\s*\{[^}]*height: max-content;[^}]*flex: 0 0 auto;/);
  assert.match(css, /data-active-workspace="rigging"\] \.voxel-workspace-controls\s*\{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
});

// Field containment
test("pose fields are bounded and screen readers get pose guidance", () => {
  assert.match(css, /\.voxel-rigging-workspace-card \.voxel-pose-library\s*\{[^}]*grid-template-columns: minmax\(0, 1fr\);[^}]*max-width: 100%;/);
  assert.match(css, /\.voxel-rigging-workspace-card \.voxel-pose-library > input,[\s\S]*?min-width: 0;[\s\S]*?width: 100%;/);
  assert.match(html, /id="voxel-mode-pose-name" aria-describedby="voxel-rig-pose-help"/);
  assert.match(html, /id="voxel-mode-pose-select" aria-describedby="voxel-rig-pose-help"/);
  assert.match(html, /class="sr-only" id="voxel-rig-pose-help"/);
});

// Animation layout
test("animation uses a larger upper viewport without redistributing other tool panels", () => {
  const animationBody = css.match(/data-active-workspace="animation"\] \.voxel-workspace-body\s*\{([^}]+)\}/g) || [];
  assert.equal(animationBody.length, 1);
  assert.match(animationBody[0], /grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(animationBody[0], /grid-auto-rows: max-content/);
  assert.match(animationBody[0], /overflow-y: auto/);
  assert.match(css, /data-active-workspace="animation"\] #voxel-workspace-preview-host \.voxel-mode-stage\s*\{[^}]*width: min\(100%, 1160px\);[^}]*height: clamp\(320px, 51vh, 560px\);[^}]*max-height: none;/);
  assert.match(css, /@media \(max-width: 680px\)\s*\{\s*\.voxel-workspace-overlay\[data-active-workspace="animation"\] #voxel-workspace-preview-host \.voxel-mode-stage\s*\{[^}]*height: clamp\(260px, 48vh, 400px\)/);
  assert.match(css, /data-active-workspace="animation"\] \.voxel-workspace-controls\s*\{[^}]*overflow: visible/);
  assert.match(css, /data-active-workspace="animation"\] \.voxel-animation-editor-grid\s*\{[^}]*grid-template-columns: 1fr/);
  assert.match(css, /data-active-workspace="animation"\] \.voxel-animation-inspector\s*\{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(css, /\.voxel-workspace-body\s*\{[^}]*grid-template-columns: minmax\(0, 1\.45fr\) minmax\(330px, \.72fr\)/);
  const body = html.slice(html.indexOf('<div class="voxel-workspace-body">'), html.indexOf('<aside aria-describedby="play-mode-help"'));
  assert.ok(body.indexOf('id="voxel-workspace-preview-host"') < body.indexOf('id="voxel-workspace-controls"'));
  assert.match(workspace, /name === "animation" \|\| previousWorkspace === "animation"/);
  assert.match(workspace, /overlay\.dataset\.activeWorkspace === "animation"\) overlay\.querySelector\("\.voxel-workspace-body"\)\?\.scrollTo/);
});

test("scrolling the frame strip does not move the stacked animation workspace vertically", () => {
  const source = fs.readFileSync(path.join(root, "modules/renderer/editor/voxel-animation.js"), "utf8");
  const helper = source.slice(source.indexOf("  function scrollVoxelModeAnimationFrame("), source.indexOf("  function loadVoxelModeAnimationFrame("));
  let nativeScrolls = 0;
  const frame = { getBoundingClientRect: () => ({left: 310, width: 80}), scrollIntoView: () => { nativeScrolls++; } };
  const strip = { scrollLeft: 20, getBoundingClientRect: () => ({left: 100, width: 240}), querySelector: () => frame };
  const overlay = { hidden: false, dataset: {activeWorkspace: "animation"} };
  const vm = require("node:vm");
  const context = vm.createContext({voxelToolWorkspaceOverlay: overlay, voxelModeTimeline: strip, requestAnimationFrame: fn => fn()});
  vm.runInContext(helper + "\nscrollVoxelModeAnimationFrame(2)", context);
  assert.equal(strip.scrollLeft, 150);
  assert.equal(nativeScrolls, 0);
  overlay.dataset.activeWorkspace = "rigging";
  vm.runInContext("scrollVoxelModeAnimationFrame(2)", context);
  assert.equal(nativeScrolls, 1);
  assert.equal(strip.scrollLeft, 150);
});
