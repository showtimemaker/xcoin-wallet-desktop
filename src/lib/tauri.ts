import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open, save } from "@tauri-apps/plugin-dialog";
import { relaunch } from "@tauri-apps/plugin-process";
import { check as checkForUpdate } from "@tauri-apps/plugin-updater";
import type { DownloadEvent, Update } from "@tauri-apps/plugin-updater";
import type {
  BalanceData,
  CoinRow,
  IdentityData,
  ReceiveData,
  SendPreview,
  SentData,
  ForumSignInResult,
  WalletSettings,
  WalletState,
} from "../types/wallet";

type InvokeEnvelope<T> = {
  ok?: T;
  error?: string;
};

async function invokeCommand<T>(
  command: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  const response = await invoke<InvokeEnvelope<T>>(command, args);
  if (response.error) throw new Error(response.error);
  return response.ok as T;
}

export type WalletSettingKey =
  | "theme"
  | "explorer"
  | "hrp"
  | "file"
  | "auto_lock_minutes"
  | "lock_on_background"
  | "auto_update";

export const walletApi = {
  getState: () => invokeCommand<WalletState>("wallet_get_state"),
  updateSetting: (key: WalletSettingKey, value: string) =>
    invokeCommand<WalletSettings>("wallet_update_setting", { key, value }),
  listFiles: () => invokeCommand<string[]>("wallet_list_files"),
  chooseFile: async (): Promise<string | null> => {
    const defaultDirectory = await invokeCommand<string | null>("wallet_choose_directory");
    const selected = await open({
      title: "Open XCoin wallet file",
      multiple: false,
      directory: false,
      defaultPath: defaultDirectory ?? undefined,
      filters: [{ name: "XCoin wallet", extensions: ["mmm"] }],
    });
    if (!selected) return null;
    await invokeCommand<WalletSettings>("wallet_update_setting", {
      key: "file",
      value: selected,
    });
    return selected;
  },
  create: (passphrase: string) =>
    invokeCommand<{ file: string; seed: string }>("wallet_create", { passphrase }),
  restore: (seed: string, passphrase: string) =>
    invokeCommand<{ file: string }>("wallet_restore", { seed, passphrase }),
  unlock: (passphrase: string) =>
    invokeCommand<boolean>("wallet_unlock", { passphrase }),
  lock: () => invokeCommand<boolean>("wallet_lock"),
  revealSeed: (passphrase: string) =>
    invokeCommand<string>("wallet_reveal_seed", { passphrase }),
  checkPassphrase: (passphrase: string) =>
    invokeCommand<boolean>("wallet_check_passphrase", { passphrase }),
  getReceiveAddress: (index = 0) =>
    invokeCommand<ReceiveData>("wallet_get_receive_address", { index }),
  getIdentity: () => invokeCommand<IdentityData>("wallet_get_identity"),
  getBalance: (index = 0) =>
    invokeCommand<BalanceData>("wallet_get_balance", { index }),
  listCoins: (index = 0) =>
    invokeCommand<CoinRow[]>("wallet_list_coins", { index }),
  backup: async (): Promise<{ backup: string } | null> => {
    const suggested = await invokeCommand<string>("wallet_backup_suggested_path");
    const destination = await save({
      title: "Save wallet backup",
      defaultPath: suggested,
      filters: [{ name: "XCoin wallet", extensions: ["mmm"] }],
    });
    if (!destination) return null;
    return invokeCommand<{ backup: string }>("wallet_backup", { destination });
  },
};

export const paymentApi = {
  previewSend: (destination: string, amount: string) =>
    invokeCommand<SendPreview>("payment_preview_send", {
      destination,
      amount,
      index: 0,
    }),
  send: (destination: string, amount: string) =>
    invokeCommand<SentData>("payment_send", {
      destination,
      amount,
      index: 0,
    }),
};

export const systemApi = {
  openUrl: (url: string) => invokeCommand<boolean>("system_open_url", { url }),
  copyText: (text: string) => invokeCommand<boolean>("system_copy_text", { text }),
};

// Prevents the window from being captured by screen recording / screenshots.
export const setContentProtected = (enabled: boolean) =>
  getCurrentWindow().setContentProtected(enabled);

export const cardApi = {
  create: () => invokeCommand<never>("card_create"),
  test: () => invokeCommand<never>("card_test"),
  getStatus: () => invokeCommand<never>("card_status"),
  cancel: () => invokeCommand<boolean>("card_cancel"),
  backup: () => invokeCommand<never>("card_backup"),
  reset: () => invokeCommand<never>("card_reset"),
};

export const forumApi = {
  signIn: () => invokeCommand<ForumSignInResult>("forum_sign_in"),
};

export type UpdateInfo = {
  version: string;
  currentVersion: string;
  body: string | null;
  date: string | null;
};

export function getUpdateCheckMessage(update: UpdateInfo | null): string | null {
  return update ? null : "You are already using the latest version.";
}

let pendingUpdate: Update | null = null;

export const updateApi = {
  check: async (): Promise<UpdateInfo | null> => {
    pendingUpdate?.close().catch(() => undefined);
    pendingUpdate = await checkForUpdate();
    if (!pendingUpdate) return null;
    return {
      version: pendingUpdate.version,
      currentVersion: pendingUpdate.currentVersion,
      body: pendingUpdate.body ?? null,
      date: pendingUpdate.date?.toString() ?? null,
    };
  },
  downloadAndInstall: async (onEvent?: (event: DownloadEvent) => void) => {
    if (!pendingUpdate) throw new Error("No update is ready");
    await pendingUpdate.downloadAndInstall(onEvent);
  },
  relaunch,
};
