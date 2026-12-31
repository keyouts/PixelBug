"use strict";

const fs = require("node:fs");
const path = require("node:path");

const BLOCKED_RELEASES = new Set([
  "keyv@6.0.0",
  "flat-cache@6.1.24",
  "file-entry-cache@11.1.6",
  "cacheable-request@13.0.20",
  "@cacheable/utils@2.5.1",
  "cacheable@2.5.1",
  "@cacheable/memory@2.2.1",
  "cache-manager@7.2.10",
  "@cacheable/node-cache@3.1.2",
  "ecto@5.0.1",
  "@cacheable/net@2.1.1"
]);
const ALLOWED_INSTALL_SCRIPTS = new Set(["electron-winstaller@5.4.0"]);
const ALLOWED_MISSING_INTEGRITY = new Set();
const REQUIRED_OVERRIDES = Object.freeze({
  "@xmldom/xmldom": "0.8.15",
  "cross-spawn": "7.1.2",
  "tar": "8.2.3",
  "@electron/asar": "4.3.4",
  "rimraf": "6.1.7",
  "glob": "15.0.20",
  "minimatch@>=7": "11.0.31",
  "semver@5": "5.7.3",
  "semver@6": "6.3.2",
  "semver@7": "7.8.6",
  "@isaacs/nonrecursive-glob-match": "1.1.15",
  "js-yaml": "4.3.3"
});
const REQUIRED_SCRIPT_POLICY = Object.freeze({ "electron-winstaller": false });

// Dependency versions
const ROOT_PINS = Object.freeze({
  "@xmldom/xmldom": REQUIRED_OVERRIDES["@xmldom/xmldom"],
  "cross-spawn": REQUIRED_OVERRIDES["cross-spawn"],
  tar: REQUIRED_OVERRIDES.tar,
  "@electron/asar": REQUIRED_OVERRIDES["@electron/asar"],
  rimraf: REQUIRED_OVERRIDES.rimraf,
  glob: REQUIRED_OVERRIDES.glob,
  minimatch: REQUIRED_OVERRIDES["minimatch@>=7"],
  semver: REQUIRED_OVERRIDES["semver@7"],
  "@isaacs/nonrecursive-glob-match": REQUIRED_OVERRIDES["@isaacs/nonrecursive-glob-match"],
  "js-yaml": REQUIRED_OVERRIDES["js-yaml"]
});

function allowedVersion(name, version) {
  if (name === "minimatch" && ["3.1.5", "5.1.9"].includes(version)) return true;
  if (name === "semver" && [REQUIRED_OVERRIDES["semver@5"], REQUIRED_OVERRIDES["semver@6"]].includes(version)) return true;
  return !Object.hasOwn(ROOT_PINS, name) || ROOT_PINS[name] === version;
}

function packageName(packagePath) {
  let name = packagePath.slice("node_modules/".length);
  const nested = name.lastIndexOf("/node_modules/");
  if (nested >= 0) name = name.slice(nested + "/node_modules/".length);
  return name;
}

function fail(message) {
  throw new Error(`Install guard: ${message}`);
}

function verify(root = path.join(__dirname, "..")) {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  const lock = JSON.parse(fs.readFileSync(path.join(root, "package-lock.json"), "utf8"));
  if (manifest.version !== lock.version || manifest.version !== lock.packages?.[""]?.version) fail("manifest and lockfile versions differ");
  if (lock.lockfileVersion !== 3) fail("package-lock.json must use lockfile version 3");
  if (Object.keys(manifest.dependencies || {}).length) fail("runtime dependencies are not permitted");
  const declared = manifest.devDependencies || {};
  if (JSON.stringify(manifest.overrides || {}) !== JSON.stringify(REQUIRED_OVERRIDES)) fail("security overrides changed");
  if (JSON.stringify(manifest.allowScripts || {}) !== JSON.stringify(REQUIRED_SCRIPT_POLICY)) fail("install script policy changed");
  for (const [name, version] of Object.entries(declared)) {
    if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) fail(`${name} must use an exact version`);
  }
  if (JSON.stringify(lock.packages?.[""]?.devDependencies || {}) !== JSON.stringify(declared)) fail("manifest and lockfile dependencies differ");
  for (const [name, version] of Object.entries(ROOT_PINS)) {
    if (lock.packages?.[`node_modules/${name}`]?.version !== version) fail(`${name} security floor changed`);
  }
  const seenScripts = [];
  const seenMissingIntegrity = [];
  for (const [packagePath, record] of Object.entries(lock.packages || {})) {
    if (!packagePath.startsWith("node_modules/") || !record?.version) continue;
    const name = packageName(packagePath);
    const identifier = `${name}@${record.version}`;
    if (!allowedVersion(name, record.version)) fail(`${identifier} violates security override`);
    if (BLOCKED_RELEASES.has(identifier)) fail(`${identifier} is blocked`);
    if (!/^https:\/\/registry\.npmjs\.org\//.test(record.resolved || "")) fail(`${identifier} uses an untrusted registry source`);
    if (!record.integrity) seenMissingIntegrity.push(identifier);
    if (record.hasInstallScript) seenScripts.push(identifier);
  }
  if (seenMissingIntegrity.some(identifier => !ALLOWED_MISSING_INTEGRITY.has(identifier))) fail(`unexpected missing integrity: ${seenMissingIntegrity.join(", ")}`);
  if (seenScripts.some(identifier => !ALLOWED_INSTALL_SCRIPTS.has(identifier))) fail(`unexpected install script: ${seenScripts.join(", ")}`);
  return Object.freeze({ packages: Object.keys(lock.packages || {}).length, installScripts: seenScripts.slice(), missingIntegrity: seenMissingIntegrity.slice() });
}

if (require.main === module) {
  const result = verify();
  process.stdout.write(`Install guard passed for ${result.packages} locked package records.\n`);
}

module.exports = Object.freeze({ verify });
