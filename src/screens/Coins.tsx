import { useEffect } from "react";
import { SmallButton } from "../components/controls/Button";
import { PageHead } from "../components/PageHead";
import { systemApi } from "../lib/tauri";
import { useWalletStore } from "../store/walletStore";

export function Coins({ active }: { active: boolean }) {
  const coins = useWalletStore((state) => state.coins);
  const walletState = useWalletStore((state) => state.walletState);
  const refreshCoins = useWalletStore((state) => state.refreshCoins);
  const notify = useWalletStore((state) => state.notify);

  useEffect(() => {
    if (active) void refreshCoins();
  }, [active, refreshCoins]);

  const openHistory = () =>
    systemApi.openUrl(
      `${walletState?.settings.explorer.replace(/\/$/, "")}/address/${coins.address}`,
    ).catch((error) =>
      notify(error instanceof Error ? error.message : String(error), "error"),
    );

  const rows = coins.data ?? [];

  return (
    <>
      <PageHead
        title="Coins"
        children={<SmallButton onClick={openHistory} disabled={!coins.address}>Full history on the explorer</SmallButton>}
      />
      {coins.error && (
        <div className="border-[3px] border-[#d6262f] bg-white p-4 text-sm">
          {rows.length ? "Showing the last result. " : ""}{coins.error}
        </div>
      )}
      {rows.length ? (
        <table className="w-full border-[3px] border-[#0b0b0b] bg-white shadow-[6px_6px_0_#0b0b0b]">
          <thead className="bg-[#0b0b0b] text-[#c7ff2e]">
            <tr>{["Transaction", "Height", "Confirmations", "Kind", "Amount"].map((label) => <th key={label} className="p-3 text-left font-mono text-[11px] uppercase">{label}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={`${row.txid}:${row.vout}`} className="border-t-2 border-[#0b0b0b]">
                <td className="select-text p-3 font-mono text-xs">{row.txid.slice(0, 12)}…:{row.vout}</td>
                <td className="select-text p-3 font-mono text-xs">{row.height ?? "–"}</td>
                <td className="select-text p-3 font-mono text-xs">{row.confirmations}</td>
                <td className="select-text p-3 font-mono text-xs">
                  {row.spendable
                    ? "Spendable"
                    : row.kind?.startsWith("Pending")
                      ? row.kind
                      : `${row.blocks_to_maturity ?? 0} blocks to go`}
                </td>
                <td className="select-text p-3 text-right font-mono text-xs font-bold">{row.amount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="border-[3px] border-[#0b0b0b] bg-white p-7 text-center shadow-[6px_6px_0_#0b0b0b]">
          {coins.loading ? "Loading coins…" : "No coins yet. Share your address from Receive."}
        </div>
      )}
    </>
  );
}
