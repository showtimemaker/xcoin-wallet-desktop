import { create } from "zustand";
import { walletApi } from "../lib/tauri";
import type {
  BalanceData,
  CoinRow,
  IdentityData,
  ReceiveData,
  Screen,
  View,
  WalletState,
} from "../types/wallet";

type Toast = {
  text: string;
  kind: "ok" | "error";
};

type PageState<T> = {
  data: T | null;
  error: string;
  loading: boolean;
};

type CoinsPageState = PageState<CoinRow[]> & {
  address: string;
};

let toastTimer: number | undefined;

const emptyOverview = (): PageState<BalanceData> => ({
  data: null,
  error: "",
  loading: false,
});

const emptyReceive = (): PageState<ReceiveData> => ({
  data: null,
  error: "",
  loading: false,
});

const emptyCoins = (): CoinsPageState => ({
  data: null,
  error: "",
  loading: false,
  address: "",
});

const emptyIdentity = (): PageState<IdentityData> => ({
  data: null,
  error: "",
  loading: false,
});

type WalletStore = {
  screen: Screen;
  walletState: WalletState | null;
  view: View;
  toast: Toast | null;
  overview: PageState<BalanceData>;
  receive: PageState<ReceiveData>;
  coins: CoinsPageState;
  identity: PageState<IdentityData>;
  setScreen: (screen: Screen) => void;
  setWalletState: (walletState: WalletState) => void;
  setView: (view: View) => void;
  refreshState: () => Promise<WalletState>;
  goUnlocked: () => Promise<void>;
  lock: () => Promise<void>;
  notify: (text: string, kind?: "ok" | "error") => void;
  clearToast: () => void;
  resetWalletData: () => void;
  refreshOverview: () => Promise<void>;
  refreshReceive: () => Promise<void>;
  refreshCoins: () => Promise<void>;
  refreshIdentity: () => Promise<void>;
};

export const useWalletStore = create<WalletStore>((set, get) => ({
  screen: "boot",
  walletState: null,
  view: "overview",
  toast: null,
  overview: emptyOverview(),
  receive: emptyReceive(),
  coins: emptyCoins(),
  identity: emptyIdentity(),

  setScreen: (screen) => set({ screen }),
  setWalletState: (walletState) => set({ walletState }),
  setView: (view) => set({ view }),

  refreshState: async () => {
    const walletState = await walletApi.getState();
    set({ walletState });
    return walletState;
  },

  goUnlocked: async () => {
    const walletState = await get().refreshState();
    set({
      walletState,
      screen: walletState.unlocked ? "shell" : "unlock",
      overview: emptyOverview(),
      receive: emptyReceive(),
      coins: emptyCoins(),
      identity: emptyIdentity(),
    });
  },

  lock: async () => {
    try {
      await walletApi.lock();
      await get().refreshState();
      set({
        screen: "unlock",
        overview: emptyOverview(),
        receive: emptyReceive(),
        coins: emptyCoins(),
        identity: emptyIdentity(),
      });
    } catch (error) {
      get().notify(error instanceof Error ? error.message : String(error), "error");
    }
  },

  notify: (text, kind = "ok") => {
    if (toastTimer !== undefined) {
      window.clearTimeout(toastTimer);
    }
    set({ toast: { text, kind } });
    toastTimer = window.setTimeout(() => {
      set({ toast: null });
      toastTimer = undefined;
    }, kind === "error" ? 7000 : 3500);
  },

  clearToast: () => {
    if (toastTimer !== undefined) {
      window.clearTimeout(toastTimer);
      toastTimer = undefined;
    }
    set({ toast: null });
  },

  resetWalletData: () =>
    set({
      overview: emptyOverview(),
      receive: emptyReceive(),
      coins: emptyCoins(),
      identity: emptyIdentity(),
    }),

  refreshOverview: async () => {
    const current = get().overview;
    if (current.loading) return;
    set({ overview: { ...current, loading: true, error: "" } });
    try {
      const data = await walletApi.getBalance();
      set({ overview: { data, error: "", loading: false } });
    } catch (error) {
      set({
        overview: {
          ...get().overview,
          error: error instanceof Error ? error.message : String(error),
          loading: false,
        },
      });
    }
  },

  refreshReceive: async () => {
    const current = get().receive;
    if (current.loading) return;
    set({ receive: { ...current, loading: true, error: "" } });
    try {
      const data = await walletApi.getReceiveAddress();
      set({ receive: { data, error: "", loading: false } });
    } catch (error) {
      set({
        receive: {
          ...get().receive,
          error: error instanceof Error ? error.message : String(error),
          loading: false,
        },
      });
    }
  },

  refreshCoins: async () => {
    const current = get().coins;
    if (current.loading) return;
    set({ coins: { ...current, loading: true, error: "" } });
    try {
      const [data, receive] = await Promise.all([
        walletApi.listCoins(),
        walletApi.getReceiveAddress(),
      ]);
      set({
        coins: {
          data,
          address: receive.address,
          error: "",
          loading: false,
        },
      });
      set({
        receive: { data: receive, error: "", loading: false },
      });
    } catch (error) {
      set({
        coins: {
          ...get().coins,
          error: error instanceof Error ? error.message : String(error),
          loading: false,
        },
      });
    }
  },

  refreshIdentity: async () => {
    const current = get().identity;
    if (current.loading) return;
    set({ identity: { ...current, loading: true, error: "" } });
    try {
      const data = await walletApi.getIdentity();
      set({ identity: { data, error: "", loading: false } });
    } catch (error) {
      set({
        identity: {
          ...get().identity,
          error: error instanceof Error ? error.message : String(error),
          loading: false,
        },
      });
    }
  },
}));
