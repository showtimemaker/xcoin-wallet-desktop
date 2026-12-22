import { beforeEach, describe, expect, it, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import { getUpdateCheckMessage, paymentApi, walletApi } from "./tauri";

const dialogMocks = vi.hoisted(() => ({
  open: vi.fn(),
  save: vi.fn(),
}));

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(),
}));

vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: dialogMocks.open,
  save: dialogMocks.save,
}));

const mockedInvoke = vi.mocked(invoke);

describe("update checks", () => {
  it("returns a latest-version message when no update is available", () => {
    expect(getUpdateCheckMessage(null)).toBe(
      "You are already using the latest version.",
    );
  });

  it("does not show a latest-version message when an update is available", () => {
    expect(
      getUpdateCheckMessage({
        version: "0.11.0",
        currentVersion: "0.10.0",
        body: null,
        date: null,
      }),
    ).toBeNull();
  });
});

describe("walletApi", () => {
  beforeEach(() => {
    mockedInvoke.mockReset();
    dialogMocks.open.mockReset();
    dialogMocks.save.mockReset();
  });

  it("returns the successful value from a Tauri envelope", async () => {
    const state = {
      file: "/tmp/wallet.mmm",
      exists: true,
      format: "mmm5",
      card: false,
      unlocked: true,
      settings: {
        theme: "dark",
        explorer: "https://superknet.com",
        hrp: "xpa",
        file: "/tmp/wallet.mmm",
        auto_lock_minutes: 0,
        lock_on_background: true,
        auto_update: true,
      },
      identity_index: 99_999_999,
      version: "2.0.0",
      platform: "test",
    };
    mockedInvoke.mockResolvedValue({ ok: state });

    await expect(walletApi.getState()).resolves.toEqual(state);
    expect(mockedInvoke).toHaveBeenCalledWith("wallet_get_state", {});
  });

  it("throws Tauri envelope errors", async () => {
    mockedInvoke.mockResolvedValue({ error: "Wallet is locked" });

    await expect(walletApi.getState()).rejects.toThrow("Wallet is locked");
  });

  it("passes auto-lock settings to Tauri", async () => {
    mockedInvoke.mockResolvedValue({
      ok: {
        theme: "system",
        explorer: "https://superknet.com",
        hrp: "xpa",
        file: "/tmp/wallet.mmm",
        auto_lock_minutes: 15,
        lock_on_background: true,
        auto_update: true,
      },
    });

    await expect(walletApi.updateSetting("auto_lock_minutes", "15")).resolves.toMatchObject({
      auto_lock_minutes: 15,
    });
    expect(mockedInvoke).toHaveBeenCalledWith("wallet_update_setting", {
      key: "auto_lock_minutes",
      value: "15",
    });

    await walletApi.updateSetting("lock_on_background", "true");
    expect(mockedInvoke).toHaveBeenLastCalledWith("wallet_update_setting", {
      key: "lock_on_background",
      value: "true",
    });

    await walletApi.updateSetting("auto_update", "false");
    expect(mockedInvoke).toHaveBeenLastCalledWith("wallet_update_setting", {
      key: "auto_update",
      value: "false",
    });
  });

  it("returns null when wallet file selection is cancelled", async () => {
    dialogMocks.open.mockResolvedValue(null);
    mockedInvoke.mockResolvedValue({ ok: "/tmp/Documents" });

    await expect(walletApi.chooseFile()).resolves.toBeNull();
    expect(mockedInvoke).toHaveBeenCalledWith("wallet_choose_directory", {});
    expect(dialogMocks.open).toHaveBeenCalledWith(
      expect.objectContaining({ defaultPath: "/tmp/Documents" }),
    );
  });

  it("returns the selected wallet file path", async () => {
    dialogMocks.open.mockResolvedValue("/tmp/another.mmm");
    mockedInvoke
      .mockResolvedValueOnce({ ok: "/tmp/current-wallet" })
      .mockResolvedValueOnce({
        ok: {
          theme: "system",
          explorer: "https://superknet.com",
          hrp: "xpa",
          file: "/tmp/another.mmm",
          auto_lock_minutes: 0,
          lock_on_background: true,
          auto_update: true,
        },
      });

    await expect(walletApi.chooseFile()).resolves.toBe("/tmp/another.mmm");
    expect(dialogMocks.open).toHaveBeenCalledWith(
      expect.objectContaining({ defaultPath: "/tmp/current-wallet" }),
    );
    expect(mockedInvoke).toHaveBeenCalledWith("wallet_update_setting", {
      key: "file",
      value: "/tmp/another.mmm",
    });
  });

  it("does nothing when the backup save dialog is cancelled", async () => {
    mockedInvoke.mockResolvedValueOnce({
      ok: "/tmp/wallet.backup.mmm",
    });
    dialogMocks.save.mockResolvedValue(null);

    await expect(walletApi.backup()).resolves.toBeNull();
    expect(dialogMocks.save).toHaveBeenCalledWith(
      expect.objectContaining({
        defaultPath: "/tmp/wallet.backup.mmm",
        filters: [{ name: "XCoin wallet", extensions: ["mmm"] }],
      }),
    );
    expect(mockedInvoke).toHaveBeenCalledTimes(1);
  });

  it("copies the backup to the path chosen in the save dialog", async () => {
    mockedInvoke
      .mockResolvedValueOnce({
        ok: "/tmp/wallet.backup.mmm",
      })
      .mockResolvedValueOnce({
        ok: { backup: "/tmp/ChosenWallet.mmm" },
      });
    dialogMocks.save.mockResolvedValue("/tmp/ChosenWallet.mmm");

    await expect(walletApi.backup()).resolves.toEqual({
      backup: "/tmp/ChosenWallet.mmm",
    });
    expect(mockedInvoke).toHaveBeenCalledWith("wallet_backup", {
      destination: "/tmp/ChosenWallet.mmm",
    });
  });

  it("passes payment preview arguments to Tauri", async () => {
    const preview = {
      amount: "100",
      fee: "100",
      change: "900",
      vsize: 200,
      inputs: 1,
      balance_before: "1000",
      balance_after: "100",
    };
    mockedInvoke.mockResolvedValue({ ok: preview });

    await expect(paymentApi.previewSend("xpa:test", "1.0")).resolves.toEqual(preview);
    expect(mockedInvoke).toHaveBeenCalledWith("payment_preview_send", {
      destination: "xpa:test",
      amount: "1.0",
      index: 0,
    });
  });
});
