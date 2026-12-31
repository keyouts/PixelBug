const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const InstallGuard = require("../scripts/install-guard");

const root = path.join(__dirname, "..");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const lock = JSON.parse(fs.readFileSync(path.join(root, "package-lock.json"), "utf8"));
const compromised = new Set([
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

function packageName(packagePath) {
  let name = packagePath.slice("node_modules/".length);
  const nested = name.lastIndexOf("/node_modules/");
  if (nested >= 0) name = name.slice(nested + "/node_modules/".length);
  return name;
}

test("install guard validates the locked dependency graph", () => {
  const result = InstallGuard.verify(root);
  assert.deepEqual(result.installScripts, ["electron-winstaller@5.4.0"]);
  assert.deepEqual(result.missingIntegrity, []);
  assert.equal(manifest.scripts.preinstall, "node scripts/install-guard.js");
  assert.equal(manifest.scripts["check:install"], "node scripts/install-guard.js");
});


test("install guard accepts safe lockfile normalization", () => {
  const temporaryRoot = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "pixel-bug-install-"));
  try {
    fs.writeFileSync(path.join(temporaryRoot, "package.json"), JSON.stringify(manifest));
    const normalizedLock = structuredClone(lock);
    normalizedLock.packages["node_modules/electron"].integrity = "sha512-normalized";
    delete normalizedLock.packages["node_modules/electron-winstaller"].hasInstallScript;
    fs.writeFileSync(path.join(temporaryRoot, "package-lock.json"), JSON.stringify(normalizedLock));
    const result = InstallGuard.verify(temporaryRoot);
    assert.deepEqual(result.installScripts, []);
    assert.deepEqual(result.missingIntegrity, []);
  } finally {
    fs.rmSync(temporaryRoot, { recursive: true, force: true });
  }
});

test("dependency manifest stays pinned and development only", () => {
  assert.deepEqual(manifest.dependencies || {}, {});
  for (const version of Object.values(manifest.devDependencies || {})) {
    assert.match(version, /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/);
  }
  assert.deepEqual(lock.packages[""].devDependencies, manifest.devDependencies);
  assert.deepEqual(manifest.overrides, {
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
  assert.equal(lock.packages["node_modules/@xmldom/xmldom"].version, "0.8.15");
});

test("lockfile uses trusted registry artifacts", () => {
  assert.equal(lock.lockfileVersion, 3);
  const missingIntegrity = [];
  for (const [packagePath, record] of Object.entries(lock.packages || {})) {
    if (!packagePath.startsWith("node_modules/") || !record.version) continue;
    assert.match(record.resolved || "", /^https:\/\/registry\.npmjs\.org\//);
    if (!record.integrity) missingIntegrity.push(`${packageName(packagePath)}@${record.version}`);
  }
  assert.deepEqual(missingIntegrity, []);
});

test("install scripts and compromised releases stay blocked", () => {
  const scriptPackages = [];
  for (const [packagePath, record] of Object.entries(lock.packages || {})) {
    if (!packagePath.startsWith("node_modules/") || !record.version) continue;
    const identifier = `${packageName(packagePath)}@${record.version}`;
    assert.equal(compromised.has(identifier), false, `${identifier} is a blocked release`);
    if (record.hasInstallScript) scriptPackages.push(identifier);
  }
  assert.deepEqual(scriptPackages, ["electron-winstaller@5.4.0"]);
});

test("fs-extra 11.3.6 uses the published registry integrity", () => {
  const expected = "sha512-w8ZNZr2mKIc7qeNaQ9AVPT1+iFaI+Avd4xudVOvdDJ8VytREi1Ft5Ih7hd9jjehod8vAM5GMsfQ/TpPf4EyoEA==";
  const records = Object.entries(lock.packages || {})
    .filter(([packagePath, record]) => packagePath.endsWith("/node_modules/fs-extra") && record?.version === "11.3.6");
  assert.equal(records.length, 2);
  for (const [packagePath, record] of records) {
    assert.equal(record.integrity, expected, `${packagePath} has an unexpected fs-extra integrity value`);
  }
});

test("windows release build is an installable NSIS package with application shortcut", () => {
  assert.equal(manifest.scripts.build, "electron-builder --win nsis");
  assert.equal(manifest.scripts.dist, "electron-builder --win nsis");
  assert.equal(manifest.build.win.target, "nsis");
  assert.equal(manifest.build.win.icon, "assets/icon.ico");
  assert.equal(manifest.build.win.artifactName, "Pixel-Bug-Setup-${version}.${ext}");
  assert.equal(manifest.build.nsis.createDesktopShortcut, "always");
  assert.equal(manifest.build.nsis.createStartMenuShortcut, true);
  assert.equal(manifest.build.nsis.shortcutName, "Pixel Bug");
  assert.equal(manifest.build.nsis.oneClick, true);
  assert.equal(manifest.build.nsis.runAfterFinish, true);
  assert.equal(manifest.build.nsis.installerIcon, "icon.ico");
  assert.equal(manifest.build.nsis.uninstallerIcon, "icon.ico");
  assert.equal(manifest.build.nsis.installerHeaderIcon, "icon.ico");
  assert.equal(fs.existsSync(path.join(root, "assets", "icon.ico")), true);
});

test("packaged application excludes development dependencies", () => {
  assert.equal(manifest.build.asar, true);
  assert.deepEqual(manifest.build.files, ["src/**/*", "assets/**/*", "package.json", "integrations/**/*"]);
  assert.equal(manifest.build.files.some(pattern => /node_modules|test|dist/.test(pattern)), false);
  assert.equal(manifest.build.electronFuses.runAsNode, false);
  assert.equal(manifest.build.electronFuses.enableNodeOptionsEnvironmentVariable, false);
  assert.equal(manifest.build.electronFuses.enableNodeCliInspectArguments, false);
  assert.equal(manifest.build.electronFuses.enableEmbeddedAsarIntegrityValidation, true);
  assert.equal(manifest.build.electronFuses.onlyLoadAppFromAsar, true);
});


test("security advisory fixes stay pinned across the locked dependency graph", () => {
  assert.equal(manifest.devDependencies.electron, "42.11.18");
  const requiredVersions = {
    "node_modules/electron": "42.11.18",
    "node_modules/glob": "15.0.20",
    "node_modules/minimatch": "11.0.31",
    "node_modules/semver": "7.8.6",
    "node_modules/app-builder-lib/node_modules/@electron/get/node_modules/semver": "6.3.2",
    "node_modules/tiny-async-pool/node_modules/semver": "5.7.3",
    "node_modules/fast-uri": "3.1.9",
    "node_modules/cross-spawn": "7.1.2",
    "node_modules/tar": "8.2.3",
    "node_modules/@isaacs/nonrecursive-glob-match": "1.1.15",
    "node_modules/js-yaml": "4.3.3",
    "node_modules/rimraf": "6.1.7",
    "node_modules/undici": "7.30.1",
    "node_modules/node-gyp/node_modules/undici": "6.29.1"
  };
  for (const [location, expectedVersion] of Object.entries(requiredVersions)) {
    const record = lock.packages[location];
    const name = packageName(location);
    const tarballName = name.split("/").at(-1);
    assert.equal(record.version, expectedVersion);
    assert.match(record.integrity, /^sha512-[a-zA-Z0-9+/]+={0,2}$/);
    assert.equal(record.resolved, `https://registry.npmjs.org/${name}/-/${tarballName}-${expectedVersion}.tgz`);
  }
});

test("Squirrel installer script remains explicitly denied for NSIS builds", () => {
  assert.deepEqual(manifest.allowScripts, { "electron-winstaller": false });
  assert.equal(lock.packages["node_modules/electron-winstaller"].version, "5.4.0");
  assert.equal(manifest.build.win.target, "nsis");
});


test("install guard rejects stale security overrides throughout the lockfile", () => {
  const temporaryRoot = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "pixel-bug-install-"));
  try {
    fs.writeFileSync(path.join(temporaryRoot, "package.json"), JSON.stringify(manifest));
    for (const [name, staleVersion] of [["cross-spawn", "7.0.6"], ["tar", "8.2.0"], ["glob", "15.0.13"], ["minimatch", "11.0.24"], ["@isaacs/nonrecursive-glob-match", "1.1.10"], ["js-yaml", "4.3.2"], ["semver", "5.7.2"], ["semver", "6.3.1"], ["semver", "7.8.5"], ["@electron/asar", "3.4.1"], ["rimraf", "6.1.4"]]) {
      const staleLock = structuredClone(lock);
      staleLock.packages["node_modules/" + name].version = staleVersion;
      fs.writeFileSync(path.join(temporaryRoot, "package-lock.json"), JSON.stringify(staleLock));
      assert.throws(() => InstallGuard.verify(temporaryRoot), /security floor changed/);
      const nestedLock = structuredClone(lock);
      nestedLock.packages["node_modules/app-builder-lib/node_modules/" + name] = {
        ...lock.packages["node_modules/" + name], version: staleVersion
      };
      fs.writeFileSync(path.join(temporaryRoot, "package-lock.json"), JSON.stringify(nestedLock));
      assert.throws(() => InstallGuard.verify(temporaryRoot), /violates security override/);
    }
  } finally {
    fs.rmSync(temporaryRoot, { recursive: true, force: true });
  }
});
