import { Choice } from "../components/UI";
import { walletApi } from "../lib/tauri";
import { useWalletStore } from "../store/walletStore";

export function Welcome() {
  const setScreen = useWalletStore((state) => state.setScreen);
  const refreshState = useWalletStore((state) => state.refreshState);
  const setWalletState = useWalletStore((state) => state.setWalletState);
  const notify = useWalletStore((state) => state.notify);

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
      <section className="flex flex-col justify-between overflow-hidden border-r-[3px] border-[#0b0b0b] bg-[#0b0b0b] p-11 text-[#c7ff2e] max-[1000px]:border-r-0 max-[1000px]:border-b-[3px] max-[1000px]:gap-6">
        <span className="self-start bg-[#c7ff2e] px-2 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0b0b0b]">
          xCoin · XID
        </span>
        <div>
          <h1 className="font-display text-[150px] leading-[0.82] max-[1000px]:text-[96px]">
            XCoin
            <br />
            Wallet
          </h1>
          <p className="mt-5 max-w-[30ch] text-lg font-medium">
            Post-quantum money. Your keys are made here and never leave this computer.
          </p>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2 font-mono text-xs font-semibold uppercase tracking-wider">
          <span>ML-DSA-65 signatures</span>
          <span>100,000,000 XID cap</span>
          <span>No premine</span>
        </div>
      </section>
      <section className="flex flex-col gap-[18px] overflow-y-auto p-10">
        <h2 className="font-display text-[40px] leading-none">Get started</h2>
        <Choice lime title="Create a new wallet" detail="A fresh seed, encrypted with your passphrase." onClick={() => setScreen("create")} />
        <Choice title="Restore from a seed" detail="You have the 64-character seed written down." onClick={() => setScreen("restore")} />
        <Choice title="Open a wallet file" detail="A .mmm file from the command-line wallet or a backup." onClick={openAnother} />
        <button className="grid cursor-not-allowed gap-1 border-[3px] border-[#a8ad9a] bg-[#d3d6cb] p-[18px] text-left opacity-60" disabled>
          <b className="font-display text-[26px]">Card wallet</b>
          <span className="text-sm text-[#4b5338]">Card software is not enabled in this build.</span>
        </button>
      </section>
    </main>
  );
}
