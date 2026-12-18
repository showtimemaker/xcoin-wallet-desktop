import { useEffect } from "react";
import { PrimaryButton } from "../components/controls/Button";
import { PageHead } from "../components/PageHead";
import { systemApi } from "../lib/tauri";
import { useWalletStore } from "../store/walletStore";

export function Receive({ active }: { active: boolean }) {
  const receive = useWalletStore((state) => state.receive);
  const refreshReceive = useWalletStore((state) => state.refreshReceive);
  const notify = useWalletStore((state) => state.notify);

  useEffect(() => {
    if (active) void refreshReceive();
  }, [active, refreshReceive]);

  const copy = async (text: string) => {
    try {
      await systemApi.copyText(text);
      notify("Address copied.", "ok");
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), "error");
    }
  };

  const data = receive.data;

  return (
    <>
      <PageHead title="Receive" />
      {receive.error && !data && (
        <div className="border-[3px] border-[#d6262f] bg-white p-4 text-sm">{receive.error}</div>
      )}
      <section className="grid grid-cols-[320px_minmax(0,1fr)] border-[3px] border-[#0b0b0b] bg-white shadow-[6px_6px_0_#0b0b0b] max-[1000px]:grid-cols-1">
        <div className="grid place-items-center border-r-[3px] border-[#0b0b0b] bg-white p-4 max-[1000px]:border-r-0 max-[1000px]:border-b-[3px] [&_svg]:h-auto [&_svg]:w-full [&_svg]:max-w-[320px]" dangerouslySetInnerHTML={{ __html: data?.qr ?? "…" }} />
        <div className="grid content-start gap-4 p-6">
          <span className="select-none inline-block w-fit bg-[#0b0b0b] px-2 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#c7ff2e]">Your XID address</span>
          <p className="select-text break-all font-mono text-sm">{data?.address ?? "…"}</p>
          <PrimaryButton className="justify-self-start" onClick={() => data && copy(data.address)} disabled={!data}>Copy address</PrimaryButton>
          <details>
            <summary className="cursor-pointer font-mono text-xs uppercase">Older single-leaf form</summary>
            <p className="select-text mt-3 break-all font-mono text-sm">{data?.carried_address}</p>
          </details>
        </div>
      </section>
    </>
  );
}
