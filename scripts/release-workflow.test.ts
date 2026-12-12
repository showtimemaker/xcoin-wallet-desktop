import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const workflow = readFileSync(path.join(process.cwd(), ".github/workflows/release.yml"), "utf8");
const stageScript = workflow.match(/- name: Stage Linux artifacts\n[\s\S]*?        run: \|\n((?:          .*\n)+)/)?.[1]
  .replace(/^          /gm, "")
  .replaceAll("${{ matrix.target }}", "test-target");
let fixture: string;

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
