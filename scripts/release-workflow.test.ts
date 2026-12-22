import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const workflow = readFileSync(path.join(process.cwd(), ".github/workflows/release.yml"), "utf8");
const artifactScript = path.join(process.cwd(), "scripts", "prepare-release-artifacts.mjs");
const tauriConfig = JSON.parse(
  readFileSync(path.join(process.cwd(), "src-tauri/tauri.conf.json"), "utf8"),
);
const stageScript = workflow.match(/- name: Stage Linux artifacts\n[\s\S]*?        run: \|\n((?:          .*\n)+)/)?.[1]
  .replace(/^          /gm, "")
  .replaceAll("${{ matrix.target }}", "test-target");
const macStageScript = workflow.match(/- name: Stage macOS artifacts\n[\s\S]*?        run: \|\n((?:          .*\n)+)/)?.[1]
  .replace(/^          /gm, "")
  .replaceAll("${{ matrix.target }}", "test-target");
const windowsStageScript = workflow.match(/- name: Stage Windows artifacts\n[\s\S]*?        run: \|\n((?:          .*\n)+)/)?.[1]
  .replace(/^          /gm, "")
  .replaceAll("${{ matrix.target }}", "test-target");
const releaseValidationScript = workflow.match(/- name: Validate release assets\n[\s\S]*?        run: \|\n((?:          .*\n)+)/)?.[1]
  .replace(/^          /gm, "")
  .replaceAll("${{ needs.prepare.outputs.version }}", "0.1.0");
let fixture: string;

describe("release metadata", () => {
  it("includes v in the release title and OS/architecture matrix metadata", () => {
    expect(workflow).toContain("name: XCoin Wallet v${{ needs.prepare.outputs.version }}");
    for (const arch of ["x64", "arm64"]) {
      expect(workflow).toContain(`arch: ${arch}`);
    }
  });

  it("uses ad-hoc macOS fallback when Apple credentials are incomplete", () => {
    expect(workflow).toContain("Select macOS signing mode");
    expect(workflow).toContain("publishing an ad-hoc-signed, unnotarized DMG");
  });

  it("deep-signs ad-hoc macOS apps and rebuilds DMGs", () => {
    expect(workflow).toContain("Prepare macOS release artifact");
    expect(workflow).toContain("bundles: app");
    expect(workflow).toContain("codesign --force --deep --sign -");
    expect(workflow).toContain("hdiutil create");
    expect(workflow).toContain("ln -s /Applications");
    expect(workflow).toContain('-srcfolder "$dmg_staging"');
    expect(workflow).toContain("unsigned-XCoin-Wallet.dmg");
  });

  it("verifies notarized macOS apps when Apple credentials are complete", () => {
    expect(workflow).toContain("HAS_APPLE_NOTARIZATION:");
    expect(workflow).toContain("codesign --verify --deep --strict");
    expect(workflow).toContain("xcrun notarytool submit");
    expect(workflow).toContain("xcrun stapler staple");
  });

  it("configures signed Tauri updater artifacts and GitHub endpoints", () => {
    expect(tauriConfig.bundle.createUpdaterArtifacts).toBe(true);
    expect(tauriConfig.plugins.updater.pubkey).toBeTruthy();
    const pubkey = tauriConfig.plugins.updater.pubkey;
    expect(pubkey).toMatch(/^[A-Za-z0-9+/]+={0,2}$/);
    const decodedPubkey = Buffer.from(pubkey, "base64").toString("utf8");
    expect(decodedPubkey).toContain("untrusted comment: minisign public key:");
    expect(decodedPubkey).toMatch(/\nRW[A-Za-z0-9+/]+\n?$/);
    expect(tauriConfig.plugins.updater.endpoints[0]).toContain(
      "latest-{{target}}-{{arch}}-{{bundle_type}}.json",
    );
    expect(workflow).toContain("TAURI_SIGNING_PRIVATE_KEY");
    expect(workflow).toContain("Validate updater signing configuration");
    expect(workflow).toContain("Sign updater artifacts");
    expect(workflow).toContain("signer sign");
    expect(workflow).toContain("expected_manifest_count=3");
    expect(workflow).toContain("latest-*.json");
  });
});

describe("release artifact names", () => {
  beforeEach(() => {
    fixture = mkdtempSync(path.join(tmpdir(), "release-artifacts-"));
  });

  afterEach(() => {
    rmSync(fixture, { recursive: true, force: true });
  });

  function createBundle(
    target: string,
    format: string,
    fileName: string,
    signed = false,
  ) {
    const directory = path.join(
      fixture,
      "src-tauri",
      "target",
      target,
      "release",
      "bundle",
      format,
    );
    mkdirSync(directory, { recursive: true });
    writeFileSync(path.join(directory, fileName), format);
    if (signed) {
      writeFileSync(
        path.join(directory, `${fileName}.sig`),
        `${fileName}-signature`,
      );
    }
  }

  it("adds the version, OS, and architecture to macOS assets", () => {
    const target = "aarch64-apple-darwin";
    createBundle(target, "dmg", "XCoin.Wallet_0.1.0_aarch64.dmg");
    createBundle(target, "macos", "XCoin-Wallet.app.tar.gz", true);

    execFileSync(
      process.execPath,
      [artifactScript, "macos", "arm64", "0.1.0", target],
      { cwd: fixture, encoding: "utf8" },
    );

    const directory = path.join(fixture, "src-tauri", "target", target, "release", "bundle", "dmg");
    expect(readdirSync(directory)).toEqual([
      "XCoin-Wallet-v0.1.0-macOS-arm64.dmg",
    ]);
  });

  it("adds the version, OS, and architecture to Windows assets", () => {
    const target = "x86_64-pc-windows-msvc";
    createBundle(
      target,
      "nsis",
      "XCoin_Wallet_0.1.0_x64-setup.exe",
      true,
    );

    execFileSync(
      process.execPath,
      [artifactScript, "windows", "x64", "0.1.0", target],
      { cwd: fixture, encoding: "utf8" },
    );

    const directory = path.join(fixture, "src-tauri", "target", target, "release", "bundle", "nsis");
    expect(readdirSync(directory)).toEqual([
      "XCoin-Wallet-v0.1.0-Windows-x64-setup.exe",
      "XCoin-Wallet-v0.1.0-Windows-x64-setup.exe.sig",
    ]);

    const manifest = JSON.parse(
      readFileSync(
        path.join(
          fixture,
          "src-tauri",
          "target",
          target,
          "release",
          "bundle",
          "latest-windows-x86_64-nsis.json",
        ),
        "utf8",
      ),
    );
    expect(manifest.url).toContain(
      "XCoin-Wallet-v0.1.0-Windows-x64-setup.exe",
    );
  });

  it("adds the version, OS, and architecture to Linux assets", () => {
    const target = "x86_64-unknown-linux-gnu";
    createBundle(target, "deb", "XCoin.Wallet_0.1.0_amd64.deb", true);
    createBundle(
      target,
      "rpm",
      "XCoin.Wallet-0.1.0-1.x86_64.rpm",
      true,
    );
    createBundle(
      target,
      "appimage",
      "XCoin.Wallet_0.1.0_amd64.AppImage",
      true,
    );

    execFileSync(
      process.execPath,
      [artifactScript, "linux", "x64", "0.1.0", target],
      { cwd: fixture, encoding: "utf8" },
    );

    for (const [format, fileName] of [
      ["deb", "XCoin-Wallet-v0.1.0-Linux-x64.deb"],
      ["rpm", "XCoin-Wallet-v0.1.0-Linux-x64.rpm"],
      ["appimage", "XCoin-Wallet-v0.1.0-Linux-x64.AppImage"],
    ]) {
      const directory = path.join(
        fixture,
        "src-tauri",
        "target",
        target,
        "release",
        "bundle",
        format,
      );
      expect(readdirSync(directory)).toEqual([fileName, `${fileName}.sig`]);
    }

    const bundle = path.join(
      fixture,
      "src-tauri",
      "target",
      target,
      "release",
      "bundle",
    );
    for (const bundleType of ["deb", "rpm", "appimage"]) {
      const manifest = JSON.parse(
        readFileSync(
          path.join(
            bundle,
            `latest-linux-x86_64-${bundleType}.json`,
          ),
          "utf8",
        ),
      );
      expect(manifest.signature).toBeTruthy();
    }
  });

  it("creates a signed macOS updater manifest", () => {
    const target = "aarch64-apple-darwin";
    createBundle(target, "dmg", "XCoin-Wallet.dmg");
    createBundle(target, "macos", "XCoin-Wallet.app.tar.gz", true);

    execFileSync(
      process.execPath,
      [artifactScript, "macos", "arm64", "0.1.0", target],
      { cwd: fixture, encoding: "utf8" },
    );

    const bundle = path.join(
      fixture,
      "src-tauri",
      "target",
      target,
      "release",
      "bundle",
    );
    const manifest = JSON.parse(
      readFileSync(
        path.join(bundle, "latest-darwin-aarch64-app.json"),
        "utf8",
      ),
    );
    expect(manifest.version).toBe("0.1.0");
    expect(manifest.url).toContain(
      "XCoin-Wallet-v0.1.0-macOS-arm64-updater.app.tar.gz",
    );
    expect(manifest.signature).toBeTruthy();
  });

  it("fails when an updater signature is missing", () => {
    const target = "aarch64-apple-darwin";
    createBundle(target, "dmg", "XCoin-Wallet.dmg");
    createBundle(target, "macos", "XCoin-Wallet.app.tar.gz");

    const result = spawnSync(
      process.execPath,
      [artifactScript, "macos", "arm64", "0.1.0", target],
      { cwd: fixture, encoding: "utf8" },
    );

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("Missing updater signature");
  });
});

describe("Linux release artifacts", () => {
  beforeEach(() => {
    fixture = mkdtempSync(path.join(tmpdir(), "linux-artifacts-"));
  });

  afterEach(() => {
    rmSync(fixture, { recursive: true, force: true });
  });

  function stage() {
    expect(stageScript).toBeDefined();
    return spawnSync("bash", ["-c", stageScript!], {
      cwd: fixture,
      env: { ...process.env, RUNNER_TEMP: fixture },
      encoding: "utf8",
    });
  }

  it("stages each bundle at the artifact root, including filenames with spaces", () => {
    for (const [format, extension] of [["deb", "deb"], ["rpm", "rpm"], ["appimage", "AppImage"]]) {
      const directory = path.join(fixture, "src-tauri/target/test-target/release/bundle", format);
      mkdirSync(directory, { recursive: true });
      writeFileSync(path.join(directory, `XCoin Wallet_amd64.${extension}`), format);
    }

    expect(stage().status).toBe(0);
    expect(readdirSync(path.join(fixture, "linux-packages")).sort()).toEqual([
      "XCoin Wallet_amd64.AppImage",
      "XCoin Wallet_amd64.deb",
      "XCoin Wallet_amd64.rpm",
    ]);
    expect(workflow).toContain("path: ${{ runner.temp }}/linux-packages/*");
  });

  it("fails when a bundle format is missing", () => {
    for (const format of ["deb", "rpm"]) {
      const directory = path.join(fixture, "src-tauri/target/test-target/release/bundle", format);
      mkdirSync(directory, { recursive: true });
      writeFileSync(path.join(directory, `XCoin Wallet_amd64.${format}`), format);
    }
    expect(stage().status).not.toBe(0);
  });
});

describe("macOS and Windows release artifacts", () => {
  beforeEach(() => {
    fixture = mkdtempSync(path.join(tmpdir(), "platform-artifacts-"));
  });

  afterEach(() => {
    rmSync(fixture, { recursive: true, force: true });
  });

  it("stages macOS installers and updater files at the artifact root", () => {
    const bundle = path.join(
      fixture,
      "src-tauri/target/test-target/release/bundle",
    );
    mkdirSync(path.join(bundle, "dmg"), { recursive: true });
    mkdirSync(path.join(bundle, "macos"), { recursive: true });
    writeFileSync(
      path.join(bundle, "dmg", "XCoin-Wallet-v0.1.0-macOS-x64.dmg"),
      "dmg",
    );
    writeFileSync(
      path.join(bundle, "macos", "XCoin-Wallet-v0.1.0-macOS-x64-updater.app.tar.gz"),
      "app",
    );
    writeFileSync(
      path.join(bundle, "macos", "XCoin-Wallet-v0.1.0-macOS-x64-updater.app.tar.gz.sig"),
      "sig",
    );
    writeFileSync(
      path.join(bundle, "latest-darwin-x86_64-app.json"),
      "{}",
    );

    expect(macStageScript).toBeDefined();
    const result = spawnSync("bash", ["-c", macStageScript!], {
      cwd: fixture,
      env: { ...process.env, RUNNER_TEMP: fixture },
      encoding: "utf8",
    });

    expect(result.status).toBe(0);
    expect(readdirSync(path.join(fixture, "macos-packages")).sort()).toEqual([
      "XCoin-Wallet-v0.1.0-macOS-x64.dmg",
      "XCoin-Wallet-v0.1.0-macOS-x64-updater.app.tar.gz",
      "latest-darwin-x86_64-app.json",
    ].sort());
  });

  it("stages Windows installers at the artifact root", () => {
    const bundle = path.join(
      fixture,
      "src-tauri/target/test-target/release/bundle",
    );
    mkdirSync(path.join(bundle, "nsis"), { recursive: true });
    writeFileSync(
      path.join(bundle, "nsis", "XCoin-Wallet-v0.1.0-Windows-x64-setup.exe"),
      "exe",
    );
    writeFileSync(
      path.join(bundle, "nsis", "XCoin-Wallet-v0.1.0-Windows-x64-setup.exe.sig"),
      "sig",
    );
    writeFileSync(
      path.join(bundle, "latest-windows-x86_64-nsis.json"),
      "{}",
    );

    expect(windowsStageScript).toBeDefined();
    const result = spawnSync("bash", ["-c", windowsStageScript!], {
      cwd: fixture,
      env: { ...process.env, RUNNER_TEMP: fixture },
      encoding: "utf8",
    });

    expect(result.status).toBe(0);
    expect(readdirSync(path.join(fixture, "windows-packages")).sort()).toEqual([
      "XCoin-Wallet-v0.1.0-Windows-x64-setup.exe",
      "latest-windows-x86_64-nsis.json",
    ].sort());
  });

  it("fails when a macOS installer is missing", () => {
    const bundle = path.join(
      fixture,
      "src-tauri/target/test-target/release/bundle",
    );
    mkdirSync(path.join(bundle, "dmg"), { recursive: true });
    mkdirSync(path.join(bundle, "macos"), { recursive: true });

    expect(macStageScript).toBeDefined();
    const result = spawnSync("bash", ["-c", macStageScript!], {
      cwd: fixture,
      env: { ...process.env, RUNNER_TEMP: fixture },
      encoding: "utf8",
    });

    expect(result.status).not.toBe(0);
  });

  it("validates macOS, Windows, and Linux installer assets before publishing", () => {
    expect(releaseValidationScript).toBeDefined();
    const releaseAssets = path.join(fixture, "release-assets");
    mkdirSync(releaseAssets);
    for (const fileName of [
      "XCoin-Wallet-v0.1.0-macOS-x64.dmg",
      "XCoin-Wallet-v0.1.0-macOS-arm64.dmg",
      "XCoin-Wallet-v0.1.0-macOS-x64-updater.app.tar.gz",
      "XCoin-Wallet-v0.1.0-macOS-arm64-updater.app.tar.gz",
      "XCoin-Wallet-v0.1.0-Windows-x64-setup.exe",
      "XCoin-Wallet-v0.1.0-Windows-arm64-setup.exe",
      "XCoin-Wallet-v0.1.0-Linux-x64.deb",
      "XCoin-Wallet-v0.1.0-Linux-arm64.deb",
      "XCoin-Wallet-v0.1.0-Linux-x64.rpm",
      "XCoin-Wallet-v0.1.0-Linux-arm64.rpm",
      "XCoin-Wallet-v0.1.0-Linux-x64.AppImage",
      "XCoin-Wallet-v0.1.0-Linux-arm64.AppImage",
    ]) {
      writeFileSync(path.join(releaseAssets, fileName), fileName);
    }

    const valid = spawnSync("bash", ["-c", releaseValidationScript!], {
      cwd: fixture,
      encoding: "utf8",
    });
    expect(valid.status).toBe(0);

    const sigAsset = path.join(releaseAssets, "XCoin-Wallet-v0.1.0-Windows-x64-setup.exe.sig");
    writeFileSync(sigAsset, "signature");
    const signatureInvalid = spawnSync("bash", ["-c", releaseValidationScript!], {
      cwd: fixture,
      encoding: "utf8",
    });
    expect(signatureInvalid.status).not.toBe(0);
    expect(signatureInvalid.stderr).toContain("Unexpected .sig release asset");
    rmSync(sigAsset);

    rmSync(
      path.join(releaseAssets, "XCoin-Wallet-v0.1.0-Windows-x64-setup.exe"),
    );
    const invalid = spawnSync("bash", ["-c", releaseValidationScript!], {
      cwd: fixture,
      encoding: "utf8",
    });
    expect(invalid.status).not.toBe(0);
    expect(invalid.stderr).toContain("Missing release asset");
  });
});
