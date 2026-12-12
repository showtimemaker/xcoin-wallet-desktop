import { beforeEach, describe, expect, it, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import { paymentApi, walletApi } from "./tauri";

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(),
}));

const mockedInvoke = vi.mocked(invoke);

describe("walletApi", () => {
  beforeEach(() => {
    mockedInvoke.mockReset();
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
      },
      identity_index: 99_999_999,
      version: "2.0.0",
      platform: "test",
      card_software: false,
      seed_reveal: null,
      selftest: "ok",
    };
    mockedInvoke.mockResolvedValue({ ok: state });

    await expect(walletApi.getState()).resolves.toEqual(state);
    expect(mockedInvoke).toHaveBeenCalledWith("wallet_get_state", {});
  });

  it("throws Tauri envelope errors", async () => {
    mockedInvoke.mockResolvedValue({ error: "Wallet is locked" });

    await expect(walletApi.getState()).rejects.toThrow("Wallet is locked");
  });

  it("passes payment preview arguments to Tauri", async () => {
    const preview = {
      fee: "100",
      change: "900",
      vsize: 200,
      inputs: 1,
      balance_before: "1000",
      balance_after: "100",
      mempool_accept: true,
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
