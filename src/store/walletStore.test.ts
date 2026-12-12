import { beforeEach, describe, expect, it, vi } from "vitest";

const walletMocks = vi.hoisted(() => ({
  getState: vi.fn(),
  getBalance: vi.fn(),
  getReceiveAddress: vi.fn(),
  listCoins: vi.fn(),
  getIdentity: vi.fn(),
  lock: vi.fn(),
}));

vi.mock("../lib/tauri", () => ({
  walletApi: walletMocks,
}));

import { useWalletStore } from "./walletStore";

const resetStore = () => {
  useWalletStore.setState({
    screen: "boot",
    walletState: null,
    view: "overview",
    toast: null,
    overview: { data: null, error: "", loading: false },
    receive: { data: null, error: "", loading: false },
    coins: { data: null, error: "", loading: false, address: "" },
    identity: { data: null, error: "", loading: false },
  });
};

describe("walletStore", () => {
  beforeEach(() => {
    resetStore();
    vi.clearAllMocks();
  });

  it("opens the shell when the wallet is unlocked", async () => {
    const walletState = {
      unlocked: true,
      exists: true,
      file: "/tmp/wallet.mmm",
    };
    walletMocks.getState.mockResolvedValue(walletState);

    await useWalletStore.getState().goUnlocked();

    expect(useWalletStore.getState().screen).toBe("shell");
    expect(useWalletStore.getState().walletState).toEqual(walletState);
  });

  it("opens unlock when the wallet is locked", async () => {
    walletMocks.getState.mockResolvedValue({ unlocked: false, exists: true });

    await useWalletStore.getState().goUnlocked();

    expect(useWalletStore.getState().screen).toBe("unlock");
  });

  it("stores balance data and clears loading state", async () => {
    const balance = {
      address: "xpa:test",
      balance: "10",
      spendable: "9",
      confirming: "1",
      pending_in: "0",
      pending_out: "0",
      immature: "0",
      total: "10",
      height: 42,
    };
    walletMocks.getBalance.mockResolvedValue(balance);

    await useWalletStore.getState().refreshOverview();

    expect(useWalletStore.getState().overview).toEqual({
      data: balance,
      error: "",
      loading: false,
    });
  });

  it("stores an overview API error", async () => {
    walletMocks.getBalance.mockRejectedValue(new Error("Explorer unavailable"));

    await useWalletStore.getState().refreshOverview();

    expect(useWalletStore.getState().overview).toEqual({
      data: null,
      error: "Explorer unavailable",
      loading: false,
    });
  });
});
