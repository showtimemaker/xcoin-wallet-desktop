import { useEffect, useRef } from "react";
import "./App.css";
import { WalletShell } from "./components/WalletShell";
import { CreateWallet, RestoreWallet } from "./screens/AuthScreens";
import { UnlockWallet } from "./screens/UnlockWallet";
import { Welcome } from "./screens/Welcome";
import { useWalletStore } from "./store/walletStore";
import { updateApi } from "./lib/tauri";

function App() {
  const screen = useWalletStore((state) => state.screen);
  const walletState = useWalletStore((state) => state.walletState);
  const toast = useWalletStore((state) => state.toast);
  const refreshState = useWalletStore((state) => state.refreshState);
  const setScreen = useWalletStore((state) => state.setScreen);
  const notify = useWalletStore((state) => state.notify);
  const autoUpdateStarted = useRef(false);

  useEffect(() => {
    let mounted = true;
    refreshState()
      .then((next) => {
        if (!mounted) return;
        if (!next.exists) setScreen("welcome");
        else if (!next.unlocked) setScreen("unlock");
        else setScreen("shell");
      })
      .catch((error) => {
        if (!mounted) return;
        notify(error instanceof Error ? error.message : String(error), "error");
        setScreen("welcome");
      });
    return () => {
      mounted = false;
    };
  }, [notify, refreshState, setScreen]);

  useEffect(() => {
    if (!walletState || autoUpdateStarted.current) return;
    if (!walletState.settings.auto_update) return;

    autoUpdateStarted.current = true;
    updateApi.check()
      .then((update) => {
        if (!update) return;
        notify(`Updating XCoin Wallet to ${update.version}`, "ok");
        return updateApi.downloadAndInstall().then(() => updateApi.relaunch());
      })
      .catch((error) => {
        notify(error instanceof Error ? error.message : String(error), "error");
      });
  }, [notify, walletState]);

  const theme = walletState?.settings.theme ?? "system";
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const applyTheme = () => {
      const dark =
        theme === "dark" ||
        (theme === "system" && media.matches);
      const resolvedTheme = dark ? "night" : "day";
      document.documentElement.dataset.theme = resolvedTheme;
      document.documentElement.style.colorScheme = resolvedTheme === "night" ? "dark" : "light";
    };

    applyTheme();
    if (theme === "system") {
      media.addEventListener("change", applyTheme);
    }

    return () => {
      if (theme === "system") {
        media.removeEventListener("change", applyTheme);
      }
    };
  }, [theme]);

  if (!walletState || screen === "boot") {
    return (
      <main className="grid h-full place-content-center gap-5 bg-[#f2f4ea] text-[#0b0b0b]">
        <div className="mx-auto h-[72px] w-[72px] border-[3px] border-[#0b0b0b] bg-[#c7ff2e] shadow-[6px_6px_0_#0b0b0b]" />
        <p className="font-mono text-sm">Opening the wallet…</p>
      </main>
    );
  }

  return (
    <div className="h-full bg-[#f2f4ea] text-[#0b0b0b]">
      {screen === "welcome" && <Welcome />}
      {screen === "create" && <CreateWallet />}
      {screen === "restore" && <RestoreWallet />}
      {screen === "unlock" && <UnlockWallet />}
      {screen === "shell" && <WalletShell />}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 max-w-[420px] border-[3px] border-[#0b0b0b] px-4 py-3 text-sm shadow-[6px_6px_0_#0b0b0b] ${
            toast.kind === "error" ? "bg-[#d6262f] text-white" : "bg-[#c7ff2e] text-[#0b0b0b]"
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}

export default App;
