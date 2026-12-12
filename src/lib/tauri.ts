import { invoke } from "@tauri-apps/api/core";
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

export type WalletSettingKey = "theme" | "explorer" | "hrp" | "file";

export const walletApi = {
  getState: () => invokeCommand<WalletState>("wallet_get_state"),
  updateSetting: (key: WalletSettingKey, value: string) =>
    invokeCommand<WalletSettings>("wallet_update_setting", { key, value }),
  listFiles: () => invokeCommand<string[]>("wallet_list_files"),
  chooseFile: () => invokeCommand<string>("wallet_choose_file"),
  create: (passphrase: string) =>
    invokeCommand<{ file: string; seed: string }>("wallet_create", { passphrase }),
  restore: (seed: string, passphrase: string) =>
    invokeCommand<{ file: string }>("wallet_restore", { seed, passphrase }),
  unlock: (passphrase: string) =>
    invokeCommand<boolean>("wallet_unlock", { passphrase }),
  lock: () => invokeCommand<boolean>("wallet_lock"),
  revealSeed: (passphrase: string) =>
    invokeCommand<string>("wallet_reveal_seed", { passphrase }),
  getReceiveAddress: (index = 0) =>
    invokeCommand<ReceiveData>("wallet_get_receive_address", { index }),
  getIdentity: () => invokeCommand<IdentityData>("wallet_get_identity"),
  getBalance: (index = 0) =>
    invokeCommand<BalanceData>("wallet_get_balance", { index }),
  listCoins: (index = 0) =>
    invokeCommand<CoinRow[]>("wallet_list_coins", { index }),
  backup: () => invokeCommand<{ backup: string }>("wallet_backup"),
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
