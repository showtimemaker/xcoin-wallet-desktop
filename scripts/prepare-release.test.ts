import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const root = process.cwd();
const script = path.join(root, "scripts", "prepare-release.mjs");
const files = [
  "package.json",
  "package-lock.json",
  "src-tauri/tauri.conf.json",
  "src-tauri/Cargo.toml",
  "src-tauri/Cargo.lock",
];
let fixture: string;

function run(version: string) {
  return execFileSync(process.execPath, [script, version], { cwd: fixture, encoding: "utf8" });
}

describe("release preparation", () => {
  beforeEach(() => {
    fixture = mkdtempSync(path.join(tmpdir(), "prepare-release-"));
    mkdirSync(path.join(fixture, "src-tauri"));
    for (const file of files) {
      copyFileSync(path.join(root, file), path.join(fixture, file));
    }
  });

  afterEach(() => {
    rmSync(fixture, { recursive: true, force: true });
  });

  it("accepts the existing version and remains idempotent", () => {
    const version = JSON.parse(readFileSync(path.join(fixture, "package.json"), "utf8")).version;
    expect(run(version)).toContain(`Release version set to ${version}`);
    const first = files.map((file) => readFileSync(path.join(fixture, file), "utf8"));
    expect(run(`v${version}`)).toContain(`Release version set to ${version}`);
    expect(files.map((file) => readFileSync(path.join(fixture, file), "utf8"))).toEqual(first);
  });

  it("updates all release versions without changing dependency versions", () => {
    const cargoPath = path.join(fixture, "src-tauri/Cargo.toml");
    const originalCargo = readFileSync(cargoPath, "utf8");
    run("2.3.4");
    expect(readFileSync(cargoPath, "utf8")).toBe(
      originalCargo.replace(/^version = ".*"$/m, 'version = "2.3.4"'),
    );
    expect(JSON.parse(readFileSync(path.join(fixture, "package.json"), "utf8")).version).toBe("2.3.4");
    const lock = JSON.parse(readFileSync(path.join(fixture, "package-lock.json"), "utf8"));
    expect([lock.version, lock.packages[""].version]).toEqual(["2.3.4", "2.3.4"]);
    expect(JSON.parse(readFileSync(path.join(fixture, "src-tauri/tauri.conf.json"), "utf8")).version).toBe("2.3.4");
    expect(readFileSync(path.join(fixture, "src-tauri/Cargo.lock"), "utf8")).toMatch(
      /name = "xcoin-wallet-desktop"\r?\nversion = "2\.3\.4"/,
    );
    expect(run("2.3.4")).toContain("Release version set to 2.3.4");
  });

  it("updates and preserves CRLF Cargo files, including for the existing version", () => {
    const cargoFiles = ["src-tauri/Cargo.toml", "src-tauri/Cargo.lock"];
    for (const file of cargoFiles) {
      const filePath = path.join(fixture, file);
      writeFileSync(filePath, readFileSync(filePath, "utf8").replace(/\r?\n/g, "\r\n"));
    }

    const original = cargoFiles.map((file) => readFileSync(path.join(fixture, file), "utf8"));
    const version = JSON.parse(readFileSync(path.join(fixture, "package.json"), "utf8")).version;
    expect(run(version)).toContain(`Release version set to ${version}`);
    expect(cargoFiles.map((file) => readFileSync(path.join(fixture, file), "utf8"))).toEqual(original);

    expect(run("2.3.4")).toContain("Release version set to 2.3.4");
    const updated = cargoFiles.map((file) => readFileSync(path.join(fixture, file), "utf8"));
    expect(updated[0]).toBe(original[0].replace(/^version = ".*"$/m, 'version = "2.3.4"'));
    expect(updated[1]).toBe(
      original[1].replace(/(name = "xcoin-wallet-desktop"\r\n)version = "[^"]+"/, '$1version = "2.3.4"'),
    );
    expect(run("2.3.4")).toContain("Release version set to 2.3.4");
    expect(cargoFiles.map((file) => readFileSync(path.join(fixture, file), "utf8"))).toEqual(updated);
  });

  it("rejects a missing root Cargo package version", () => {
    const cargoPath = path.join(fixture, "src-tauri/Cargo.toml");
    writeFileSync(cargoPath, readFileSync(cargoPath, "utf8").replace(/^version = ".*"\r?\n/m, ""));
    const result = spawnSync(process.execPath, [script, "2.3.4"], { cwd: fixture, encoding: "utf8" });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("Could not find the root package version");
  });
});
