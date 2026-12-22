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
    ? [
        { directory: "dmg", extension: ".dmg", suffix: "" },
        {
          directory: "macos",
          extension: ".app.tar.gz",
          suffix: "-updater",
          updaterBundleType: "app",
        },
      ]
    : rawOs === "windows"
      ? [
          {
            directory: "nsis",
            extension: ".exe",
            suffix: "-setup",
            updaterBundleType: "nsis",
          },
        ]
      : [
          {
            directory: "deb",
            extension: ".deb",
            suffix: "",
            updaterBundleType: "deb",
          },
          {
            directory: "rpm",
            extension: ".rpm",
            suffix: "",
            updaterBundleType: "rpm",
          },
          {
            directory: "appimage",
            extension: ".AppImage",
            suffix: "",
            updaterBundleType: "appimage",
          },
        ];

const manifests = [];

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
        entry.name
          .toLowerCase()
          .endsWith(specification.extension.toLowerCase()),
    )
    .map((entry) => entry.name);

  if (matchingFiles.length !== 1) {
    throw new Error(
      `Expected exactly one ${specification.extension} bundle in ${directory}, found ${matchingFiles.length}`,
    );
  }

  const [fileName] = matchingFiles;
  const destinationName =
    `${prefix}${specification.suffix}${specification.extension}`;
  const source = path.join(directory, fileName);
  const destination = path.join(directory, destinationName);
  if (source !== destination) {
    fs.renameSync(source, destination);
  }

  if (specification.updaterBundleType) {
    const sourceSignature = `${source}.sig`;
    const destinationSignature = `${destination}.sig`;
    if (!fs.existsSync(sourceSignature)) {
      throw new Error(`Missing updater signature: ${sourceSignature}`);
    }
    if (sourceSignature !== destinationSignature) {
      fs.renameSync(sourceSignature, destinationSignature);
    }

    const signature = fs.readFileSync(destinationSignature, "utf8").trim();
    if (!signature) {
      throw new Error(`Updater signature is empty: ${destinationSignature}`);
    }

    const platform =
      rawOs === "macos" ? "darwin" : rawOs === "windows" ? "windows" : "linux";
    const architecture = archName === "arm64" ? "aarch64" : "x86_64";
    const updaterTarget =
      `${platform}-${architecture}-${specification.updaterBundleType}`;
    const manifest = {
      version,
      notes: `XCoin Wallet v${version}`,
      url: `https://github.com/showtimemaker/xcoin-wallet-desktop/releases/download/v${version}/${encodeURIComponent(destinationName)}`,
      signature,
    };
    const manifestName = `latest-${updaterTarget}.json`;
    fs.writeFileSync(
      path.join(bundleRoot, manifestName),
      `${JSON.stringify(manifest, null, 2)}\n`,
    );
    manifests.push(manifestName);
  }
}

console.log(
  `Release artifacts named for ${osName} ${archName} v${version}; created ${manifests.join(", ")}`,
);
