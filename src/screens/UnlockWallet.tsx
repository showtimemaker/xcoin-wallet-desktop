import { useState } from "react";
import type * as React from "react";
import { Field } from "../components/UI";
import { validateUnlockPassphrase } from "../lib/validation";
import { walletApi } from "../lib/tauri";
import { useWalletStore } from "../store/walletStore";

export function UnlockWallet() {
  const [busy, setBusy] = useState(false);
  const [passphrase, setPassphrase] = useState("");
  const walletState = useWalletStore((state) => state.walletState);
  const refreshState = useWalletStore((state) => state.refreshState);
  const setWalletState = useWalletStore((state) => state.setWalletState);
  const setScreen = useWalletStore((state) => state.setScreen);
  const goUnlocked = useWalletStore((state) => state.goUnlocked);
  const notify = useWalletStore((state) => state.notify);

  if (!walletState) return null;

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const passphraseError = validateUnlockPassphrase(passphrase);
    if (passphraseError) return notify(passphraseError, "error");
    setBusy(true);
    try {
      await walletApi.unlock(passphrase);
      await goUnlocked();
      notify("Wallet unlocked.", "ok");
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), "error");
    } finally {
      setBusy(false);
    }
  };

  const openAnother = async () => {
    try {
      const selected = await walletApi.chooseFile();
      if (!selected) return;
      const next = await refreshState();
      setWalletState(next);
      setScreen(next.unlocked ? "shell" : "unlock");
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), "error");
    }
  };

  return (
    <main className="grid h-full grid-cols-[minmax(0,1fr)_460px] max-[1000px]:grid-cols-1 max-[1000px]:overflow-y-auto">
      <section className="flex flex-col justify-between border-r-[3px] border-[#0b0b0b] bg-[#0b0b0b] p-11 text-[#c7ff2e]">
        <span className="self-start bg-[#c7ff2e] px-2 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0b0b0b]">Locked</span>
        <h1 className="font-display text-[150px] leading-[0.82]">XCoin<br />Wallet</h1>
        <div className="font-mono text-xs uppercase">{walletState.settings.hrp === "xpa" ? "Mainnet" : "Testnet"} · {walletState.settings.explorer.replace(/^https?:\/\//, "")}</div>
      </section>
      <section className="flex flex-col gap-[18px] p-10">
        <h2 className="font-display text-[40px]">Unlock</h2>
        <p className="break-all font-mono text-xs text-[#4b5338]">{walletState.file}</p>
        <form onSubmit={submit} className="grid gap-4">
          <Field
            name="pw"
            label="Passphrase"
            type="password"
            value={passphrase}
            onChange={setPassphrase}
            autoComplete="current-password"
            validator={validateUnlockPassphrase}
          />
          <button className="primaryButton justify-self-start" type="submit" disabled={busy}>
            {busy ? "Unlocking…" : "Unlock →"}
          </button>
        </form>
        <div className="flex gap-4">
          <button className="underline underline-offset-4 font-mono text-xs uppercase" onClick={openAnother}>Open another wallet file</button>
          <button className="underline underline-offset-4 font-mono text-xs uppercase" onClick={() => setScreen("welcome")}>New or restored wallet</button>
        </div>
      </section>
    </main>
  );
}
