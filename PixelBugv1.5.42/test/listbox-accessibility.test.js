"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const access = require("../src/modules/listbox-accessibility");

function element() {
  return {
    attributes: new Map(), children: [], tabIndex: 0,
    setAttribute(key, value) { this.attributes.set(key, value); },
    getAttribute(key) { return this.attributes.get(key); },
    removeAttribute(key) { this.attributes.delete(key); },
    appendChild(child) { this.children.push(child); },
    replaceChildren() { this.children = []; },
    contains(child) { return child === this || this.children.includes(child); }
  };
}

// Active options
test("listboxes preserve keyboard focus and expose exactly one active option after rebuilding", () => {
  const list = element(), old = element(), other = element(), doc = { activeElement: old };
  list.focus = () => { doc.activeElement = list; };
  access.append(list, old, "old-option", true);
  access.reset(list, doc);
  assert.equal(doc.activeElement, list);
  assert.equal(list.getAttribute("aria-activedescendant"), undefined);
  access.append(list, element(), "first-option", false);
  access.append(list, other, "second-option", true);
  assert.equal(list.getAttribute("aria-activedescendant"), "second-option");
  assert.deepEqual(list.children.map(item => item.getAttribute("role")), ["option", "option"]);
  assert.deepEqual(list.children.map(item => item.tabIndex), [-1, -1]);
  assert.deepEqual(list.children.map(item => item.getAttribute("aria-selected")), ["false", "true"]);
  doc.activeElement = element();
  access.reset(list, doc);
  assert.notEqual(doc.activeElement, list);
});

// Shared wiring
test("rig and animation lists share selection semantics, and playback avoids repeated announcements", () => {
  const root = path.join(__dirname,"../src");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.ok(html.indexOf("listbox-accessibility.js") < html.indexOf("voxel-armature.js"));
  for (const [file, id] of [["voxel-posing.js","voxelModePartList"],["voxel-armature.js","voxelModeBoneList"],["voxel-animation.js","voxelModeTimeline"]]) {
    const source = fs.readFileSync(path.join(root, "modules/renderer/editor", file),"utf8");
    assert.ok(source.includes(`PixelBugListboxAccess.reset(${id})`));
    assert.ok(source.includes(`PixelBugListboxAccess.append(${id}, button`));
  }
  const animation = fs.readFileSync(path.join(root, "modules/renderer/editor/voxel-animation.js"),"utf8");
  assert.match(animation, /voxelModeAnimationPlaying \? "off" : "polite"/);
  assert.match(animation, /voxelModeFrameOutput.textContent !== text/);
});
