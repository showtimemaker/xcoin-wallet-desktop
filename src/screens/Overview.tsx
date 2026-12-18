import { useEffect, useRef, useState } from "react";
import { SmallButton } from "../components/controls/Button";
import { PageHead } from "../components/PageHead";
import { systemApi } from "../lib/tauri";
import { useWalletStore } from "../store/walletStore";

export function Overview({ active }: { active: boolean }) {
  const overview = useWalletStore((state) => state.overview);
  const walletState = useWalletStore((state) => state.walletState);
  const refreshOverview = useWalletStore((state) => state.refreshOverview);
  const notify = useWalletStore((state) => state.notify);

  useEffect(() => {
    if (!active) return;

    void refreshOverview();
    const interval = window.setInterval(() => {
      void refreshOverview();
    }, 60_000);

    return () => window.clearInterval(interval);
  }, [active, refreshOverview]);

  const copy = async (text: string) => {
    try {
      await systemApi.copyText(text);
      notify("Address copied.", "ok");
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), "error");
    }
  };

  const refresh = async () => {
    await refreshOverview();
  };

  const balance = overview.data;
  const balanceText = balance?.total ?? "";

  if (!balance && overview.error) {
    return (
      <>
        <PageHead
          title="Overview"
          children={<SmallButton onClick={refresh} disabled={overview.loading}>Refresh</SmallButton>}
        />
        <div className="grid gap-3 border-[3px] border-[#0b0b0b] bg-white p-5">
          <b className="font-display text-2xl">Balance unavailable</b>
          <p>{overview.error}</p>
          <SmallButton className="justify-self-start" onClick={refresh}>Try again</SmallButton>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHead
        title="Overview"
        children={<SmallButton onClick={refresh} disabled={overview.loading}>{overview.loading ? "Refreshing…" : "Refresh"}</SmallButton>}
      />
      {overview.error && balance && (
        <div className="border-[3px] border-[#d6262f] bg-white px-4 py-3 text-sm">
          Showing the last result. Refresh failed: {overview.error}
        </div>
      )}
      <section className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] border-[3px] border-[#0b0b0b] bg-white shadow-[6px_6px_0_#0b0b0b] max-[1000px]:grid-cols-1">
        <div className="balance-hero border-r-[3px] border-[#0b0b0b] bg-[#c7ff2e] p-6 max-[1000px]:border-r-0 max-[1000px]:border-b-[3px]">
          <span className="select-none inline-block bg-[#0b0b0b] px-2 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#c7ff2e]">Balance</span>
          <div className="mt-4 flex min-w-0 items-baseline gap-3">
            <BalanceValue value={balanceText} />
            <span className="select-none shrink-0 font-mono text-[22px] font-bold">XID</span>
          </div>
        </div>
        <dl className="grid grid-auto-rows-fr">
          {[
            ["Available now", balance?.spendable],
            ["Confirming", balance?.confirming],
            ["Mined, maturing", balance?.immature],
            ["Block height", balance?.height],
          ].map(([label, value]) => (
            <div key={String(label)} className="flex items-baseline justify-between gap-3 border-b-2 border-[#0b0b0b] px-[18px] py-[14px] last:border-b-0">
              <dt className="select-none font-mono text-[11px] font-semibold uppercase tracking-wider text-[#4b5338]">{label}</dt>
              <dd className="select-text font-display text-[26px]">{value ?? "…"}</dd>
            </div>
          ))}
        </dl>
      </section>
      {balance?.address && (
        <section className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 border-[3px] border-[#0b0b0b] bg-white p-4 shadow-[6px_6px_0_#0b0b0b]">
          <span className="select-none inline-block bg-[#0b0b0b] px-2 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#c7ff2e]">Address</span>
          <span className="select-text break-all font-mono text-sm">{balance.address}</span>
          <SmallButton onClick={() => copy(balance.address ?? "")}>Copy</SmallButton>
        </section>
      )}
      {walletState && (
        <p className="max-w-[72ch] text-[13.5px] text-[#4b5338]">
          Mined coins become spendable after 1,000 blocks. When you send, Available
          now drops by the amount plus fee right away; payments sent to you stay out
          of it until they confirm. Confirming nets incoming payments against
          outgoing ones. Balances come from{" "}
          {walletState.settings.explorer.replace(/^https?:\/\//, "")}; your keys and signing stay on this computer.
        </p>
      )}
    </>
  );
}

function BalanceValue({ value }: { value: string }) {
  const balanceValueRef = useRef<HTMLBRElement>(null);
  const [displayValue, setDisplayValue] = useState(value);

  useEffect(() => {
    const element = balanceValueRef.current;
    if (!element) return;

    setDisplayValue(value);

    const fitBalanceValue = () => {
      const availableWidth = element.clientWidth;
      if (!availableWidth) return;

      const context = document.createElement("canvas").getContext("2d");
      if (!context) return;

      const style = getComputedStyle(element);
      context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;

      if (context.measureText(value).width <= availableWidth) {
        setDisplayValue(value);
        return;
      }

      const characters = Array.from(value);
      let low = 0;
      let high = characters.length;

      while (low < high) {
        const middle = Math.ceil((low + high) / 2);
        const candidate = characters.slice(0, middle).join("");

        if (context.measureText(candidate).width <= availableWidth) {
          low = middle;
        } else {
          high = middle - 1;
        }
      }

      setDisplayValue(characters.slice(0, low).join(""));
    };

    const frame = window.requestAnimationFrame(fitBalanceValue);
    const observer = new ResizeObserver(fitBalanceValue);
    observer.observe(element);
    void document.fonts.ready.then(fitBalanceValue);

    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [value]);

  return (
    <b
      ref={balanceValueRef}
      className="min-w-0 flex-1 overflow-hidden whitespace-nowrap text-[92px] leading-[0.85] text-left font-display select-text"
      title={value}
    >
      {displayValue}
    </b>
  );
}