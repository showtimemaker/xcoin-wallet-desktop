export type Screen = "boot" | "welcome" | "create" | "restore" | "unlock" | "shell";

export type View = "overview" | "receive" | "send" | "coins" | "identity" | "settings";

export type WalletSettings = {
  theme: "system" | "light" | "dark";
  explorer: string;
  hrp: "xpa" | "txa";
  file: string;
  auto_lock_minutes: number;
  lock_on_background: boolean;
  auto_update: boolean;
};

export type WalletState = {
  file: string;
  exists: boolean;
  format: string;
  card: boolean;
  unlocked: boolean;
  settings: WalletSettings;
  identity_index: number;
  version: string;
  platform: string;
};

export type BalanceData = {
  address: string | null;
  balance: string;
  spendable: string;
  confirming: string;
  pending_in: string;
  pending_out: string;
  immature: string;
  total: string;
  height: number;
};

export type ReceiveData = {
  address: string;
  carried_address: string;
  index: number;
  qr: string;
};

export type CoinRow = {
  txid: string;
  vout: number;
  amount: string;
  kind: string | null;
  height: number | null;
  confirmations: number;
  coinbase: boolean;
  spendable: boolean;
  blocks_to_maturity?: number;
};

export type IdentityData = {
  identity: string;
  index: number;
};

export type SendPreview = {
  amount: string;
  fee: string;
  change: string;
  vsize: number;
  inputs: number;
  balance_before: string;
  balance_after: string;
};

export type SentData = {
  broadcast: boolean;
  txid: string;
  amount: string;
  fee: string;
};

export type ForumSignInResult = {
  identity: string;
  login_url: string;
  badges: unknown;
  role: string | null;
  moved_from: string | null;
};
