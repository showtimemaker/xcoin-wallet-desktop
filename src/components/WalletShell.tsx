import { XidMark } from "./UI";
import { useWalletStore } from "../store/walletStore";
import { Overview } from "../screens/Overview";
import { Receive } from "../screens/Receive";
import { Send } from "../screens/Send";
import { Coins } from "../screens/Coins";
import { Identity } from "../screens/Identity";
import { Settings } from "../screens/Settings";
import type { View } from "../types/wallet";

const NAV_ITEMS: [View, string][] = [
  ["overview", "Overview"],
  ["receive", "Receive"],
  ["send", "Send"],
  ["coins", "Coins"],
  ["identity", "Identity"],
  ["settings", "Settings"],
];

export function WalletShell() {
  const walletState = useWalletStore((state) => state.walletState);
  const view = useWalletStore((state) => state.view);
  const setView = useWalletStore((state) => state.setView);
  const lock = useWalletStore((state) => state.lock);

  if (!walletState) return null;

  return (
    <div className="grid h-full grid-cols-[248px_minmax(0,1fr)] max-[880px]:grid-cols-[210px_minmax(0,1fr)]">
      <aside className="flex min-h-0 select-none flex-col border-r-[3px] border-[#0b0b0b] bg-[#f2f4ea]">
        <div className="flex items-center gap-3 border-b-[3px] border-[#0b0b0b] p-[18px]">
          <XidMark className="h-[38px] w-[38px] border-[3px] border-[#0b0b0b]" />
          <div>
            <b className="block font-display text-[26px] leading-[0.9]">XCoin Wallet</b>
            <span className="mt-1 block font-mono text-[10px] uppercase tracking-widest text-[#4b5338]">
              {walletState.settings.hrp === "xpa" ? "Mainnet" : "Testnet"} · v{walletState.version}
            </span>
          </div>
        </div>
        <nav className="flex flex-1 flex-col py-2">
          {NAV_ITEMS.map(([key, label]) => (
            <button
              key={key}
              onClick={() => setView(key)}
              className={`border-l-[6px] px-[18px] py-[14px] text-left font-mono text-[13px] font-semibold uppercase tracking-[0.12em] ${
                view === key
                  ? "border-[#0b0b0b] bg-[#c7ff2e] text-[#0b0b0b]"
                  : "navItemInactive border-transparent text-[#0b0b0b]"
              }`}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className="grid gap-3 border-t-[3px] border-[#0b0b0b] p-[18px]">
          <button className="smallButton" onClick={() => void lock()}>Lock wallet</button>
        </div>
      </aside>
      <main className="min-h-0 overflow-y-auto">
        <div className="mx-auto grid max-w-[1080px] gap-6 p-[30px_36px_48px]">
          <div aria-hidden={view !== "overview"} className={view === "overview" ? "grid gap-6" : "hidden"}>
            <Overview active={view === "overview"} />
          </div>
          <div aria-hidden={view !== "receive"} className={view === "receive" ? "grid gap-6" : "hidden"}>
            <Receive active={view === "receive"} />
          </div>
          <div aria-hidden={view !== "send"} className={view === "send" ? "grid gap-6" : "hidden"}>
            <Send />
          </div>
          <div aria-hidden={view !== "coins"} className={view === "coins" ? "grid gap-6" : "hidden"}>
            <Coins active={view === "coins"} />
          </div>
          <div aria-hidden={view !== "identity"} className={view === "identity" ? "grid gap-6" : "hidden"}>
            <Identity active={view === "identity"} />
          </div>
          <div aria-hidden={view !== "settings"} className={view === "settings" ? "grid gap-6" : "hidden"}>
            <Settings />
          </div>
        </div>
      </main>
    </div>
  );
}
