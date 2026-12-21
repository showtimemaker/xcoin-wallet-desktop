import fs from "node:fs";
import path from "node:path";

const [rawOs, rawArch, rawVersion, target] = process.argv.slice(2);

if (!rawOs || !rawArch || !rawVersion || !target) {
  throw new Error(
    "Usage: node scripts/prepare-release-artifacts.mjs <os> <arch> <version> <target>",
  );
}

const osNames = {
  macos: "macOS",
  windows: "Windows",
  linux: "Linux",
};
const archNames = {
  x64: "x64",
  arm64: "arm64",
};
const version = rawVersion.startsWith("v") ? rawVersion.slice(1) : rawVersion;

if (!osNames[rawOs]) {
  throw new Error(`Unsupported release OS "${rawOs}"`);
}
if (!archNames[rawArch]) {
  throw new Error(`Unsupported release architecture "${rawArch}"`);
}

const osName = osNames[rawOs];
const archName = archNames[rawArch];
const prefix = `XCoin-Wallet-v${version}-${osName}-${archName}`;
const bundleRoot = path.join(
  process.cwd(),
  "src-tauri",
  "target",
  target,
  "release",
  "bundle",
);

const specifications =
  rawOs === "macos"
    ? [{ directory: "dmg", extension: ".dmg", suffix: "" }]
    : rawOs === "windows"
      ? [{ directory: "nsis", extension: ".exe", suffix: "-setup" }]
      : [
          { directory: "deb", extension: ".deb", suffix: "" },
          { directory: "rpm", extension: ".rpm", suffix: "" },
          { directory: "appimage", extension: ".AppImage", suffix: "" },
        ];

for (const specification of specifications) {
  const directory = path.join(bundleRoot, specification.directory);
  if (!fs.existsSync(directory)) {
    throw new Error(`Missing bundle directory: ${directory}`);
  }

  const matchingFiles = fs
    .readdirSync(directory, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isFile() &&
        path.extname(entry.name).toLowerCase() ===
          specification.extension.toLowerCase(),
    )
    .map((entry) => entry.name);

  if (matchingFiles.length === 0) {
    throw new Error(
      `Missing ${specification.extension} bundle in ${directory}`,
    );
  }

  for (const fileName of matchingFiles) {
    const destinationName =
      `${prefix}${specification.suffix}${specification.extension}`;
    const source = path.join(directory, fileName);
    const destination = path.join(directory, destinationName);
    if (source !== destination) {
      fs.renameSync(source, destination);
    }
  }
}

const updaterSpecifications =
  rawOs === "macos"
    ? { directory: "macos", extensions: [".app.tar.gz"] }
    : rawOs === "windows"
      ? { directory: "nsis", extensions: [".nsis.zip", ".zip"] }
      : { directory: "appimage", extensions: [".AppImage.tar.gz"] };

const updaterDirectory = path.join(bundleRoot, updaterSpecifications.directory);
if (fs.existsSync(updaterDirectory)) {
  const updaterFiles = fs
    .readdirSync(updaterDirectory, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .filter((fileName) =>
      updaterSpecifications.extensions.some((extension) =>
        fileName.toLowerCase().endsWith(extension.toLowerCase()),
      ),
    );

  for (const fileName of updaterFiles) {
    const signatureName = `${fileName}.sig`;
    const signaturePath = path.join(updaterDirectory, signatureName);
    if (!fs.existsSync(signaturePath)) continue;

    const updaterSuffix =
      rawOs === "macos"
        ? "-updater.app.tar.gz"
        : rawOs === "windows"
          ? "-updater.nsis.zip"
          : "-updater.AppImage.tar.gz";
    const updaterName = `${prefix}${updaterSuffix}`;
    const updaterPath = path.join(updaterDirectory, updaterName);
    const sourcePath = path.join(updaterDirectory, fileName);
    if (sourcePath !== updaterPath) {
      fs.renameSync(sourcePath, updaterPath);
    }
    fs.renameSync(
      signaturePath,
      path.join(updaterDirectory, `${updaterName}.sig`),
    );

    const target =
      rawOs === "macos"
        ? `darwin-${archName === "arm64" ? "aarch64" : "x86_64"}`
        : `${rawOs === "windows" ? "windows" : "linux"}-${archName === "arm64" ? "aarch64" : "x86_64"}`;
    const signature = fs.readFileSync(
      path.join(updaterDirectory, `${updaterName}.sig`),
      "utf8",
    ).trim();
    const manifest = {
      version,
      notes: `XCoin Wallet v${version}`,
      url: `https://github.com/showtimemaker/xcoin-wallet-desktop/releases/download/v${version}/${encodeURIComponent(updaterName)}`,
      signature,
    };
    fs.writeFileSync(
      path.join(bundleRoot, `latest-${target}.json`),
      `${JSON.stringify(manifest, null, 2)}\n`,
    );
  }
}

console.log(`Release artifacts named for ${osName} ${archName} v${version}`);
