import fs from "node:fs";
import path from "node:path";

const rawVersion = process.argv[2] || process.env.RELEASE_VERSION;

if (!rawVersion) {
  throw new Error("Pass a release version, for example: npm run release:prepare -- 1.2.3");
}

const version = rawVersion.startsWith("v") ? rawVersion.slice(1) : rawVersion;
const semverPattern =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

if (!semverPattern.test(version)) {
  throw new Error(`Invalid release version "${rawVersion}". Use semantic versions such as 1.2.3 or v1.2.3-beta.1`);
}

const root = process.cwd();
const files = {
  package: path.join(root, "package.json"),
  packageLock: path.join(root, "package-lock.json"),
  tauriConfig: path.join(root, "src-tauri", "tauri.conf.json"),
  cargo: path.join(root, "src-tauri", "Cargo.toml"),
  cargoLock: path.join(root, "src-tauri", "Cargo.lock"),
};

function updateJson(file, update) {
  const original = fs.readFileSync(file, "utf8");
  const json = JSON.parse(original);
  update(json);
  const updated = `${JSON.stringify(json, null, 2)}\n`;
  if (updated !== original) {
    fs.writeFileSync(file, updated);
  }
}

updateJson(files.package, (json) => {
  json.version = version;
});

updateJson(files.packageLock, (json) => {
  json.version = version;
  if (json.packages?.[""]) {
    json.packages[""].version = version;
  }
});

updateJson(files.tauriConfig, (json) => {
  json.version = version;
});

const cargoOriginal = fs.readFileSync(files.cargo, "utf8");
const packageStart = cargoOriginal.indexOf("[package]");
if (packageStart === -1) {
  throw new Error(`Could not find [package] in ${files.cargo}`);
}
const nextSection = cargoOriginal.indexOf("\n[", packageStart + "[package]".length);
const packageEnd = nextSection === -1 ? cargoOriginal.length : nextSection;
const cargoPackage = cargoOriginal.slice(packageStart, packageEnd);
const cargoVersion = /^(\s*version\s*=\s*)"[^\"]*"$/m;
if (!cargoVersion.test(cargoPackage)) {
  throw new Error(`Could not find the root package version in ${files.cargo}`);
}
const updatedCargoPackage = cargoPackage.replace(
  cargoVersion,
  `$1"${version}"`,
);
const cargoUpdated =
  cargoOriginal.slice(0, packageStart) +
  updatedCargoPackage +
  cargoOriginal.slice(packageEnd);
if (cargoUpdated !== cargoOriginal) {
  fs.writeFileSync(files.cargo, cargoUpdated);
}

const cargoLockOriginal = fs.readFileSync(files.cargoLock, "utf8");
const rootCargoPackage =
  /(\[\[package\]\]\r?\nname = "xcoin-wallet-desktop"\r?\n)version = "[^"]+"/;
const cargoLockUpdated = cargoLockOriginal.replace(
  rootCargoPackage,
  `$1version = "${version}"`,
);
if (cargoLockUpdated === cargoLockOriginal && !cargoLockOriginal.match(rootCargoPackage)) {
  throw new Error(`Could not find xcoin-wallet-desktop in ${files.cargoLock}`);
}
if (cargoLockUpdated !== cargoLockOriginal) {
  fs.writeFileSync(files.cargoLock, cargoLockUpdated);
}

console.log(`Release version set to ${version}`);
