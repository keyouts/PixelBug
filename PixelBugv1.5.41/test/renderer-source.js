"use strict";

const fs = require("node:fs");
const path = require("node:path");

// Renderer sources
const root = path.join(__dirname, "..", "src");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const scripts = Array.from(read("index.html").matchAll(/<script src="\.\/(modules\/renderer\/editor\/[a-z-]+\.js|renderer\.js)"><\/script>/g), match => match[1]);
module.exports = scripts.map(read).join("\n");
