import { useEffect, useState } from "react";
import { PrimaryButton, SmallButton } from "../components/controls/Button";
import { PageHead } from "../components/PageHead";
import { XidIdenticon } from "../components/XidIdenticon";
import { forumApi, systemApi } from "../lib/tauri";
import { useWalletStore } from "../store/walletStore";

export function Identity({ active }: { active: boolean }) {
  const identity = useWalletStore((state) => state.identity);
  const refreshIdentity = useWalletStore((state) => state.refreshIdentity);
  const notify = useWalletStore((state) => state.notify);
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    if (active) void refreshIdentity();
  }, [active, refreshIdentity]);

  const data = identity.data;

  const copy = async () => {
    if (!data) return;
    try {
      await systemApi.copyText(data.identity);
      notify("Identity copied.", "ok");
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), "error");
    }
  };

  const signIn = async () => {
    if (signingIn) return;
    setSigningIn(true);
    try {
      await forumApi.signIn();
      notify("MineDifferent sign-in opened.", "ok");
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), "error");
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <>
      <PageHead title="Identity" />
      {identity.error && !data && (
        <div className="border-[3px] border-[#d6262f] bg-white p-4 text-sm">{identity.error}</div>
      )}
      <section className="grid grid-cols-[300px_minmax(0,1fr)] border-[3px] border-[#0b0b0b] bg-white shadow-[6px_6px_0_#0b0b0b] max-[1000px]:grid-cols-1">
        <div className="grid h-full min-h-[300px] w-full place-items-center border-r-[3px] border-[#0b0b0b] bg-white p-[12px] max-[1000px]:h-auto max-[1000px]:min-h-0 max-[1000px]:w-full max-[1000px]:border-r-0 max-[1000px]:border-b-[3px]">
          <XidIdenticon identity={data?.identity} className="h-[270px] w-[270px] max-[420px]:h-[220px] max-[420px]:w-[220px]" />
        </div>
        <div className="grid content-start gap-4 p-6">
          <span className="select-none inline-block w-fit bg-[#0b0b0b] px-2 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#c7ff2e]">Your XID identity</span>
          <h3 className="font-display text-[30px]">Key number 100,000,000</h3>
          <p className="select-text break-all font-mono text-sm">{data?.identity ?? "…"}</p>
          {identity.error && data && (
            <p className="text-sm text-[#d6262f]">Showing the last result. Refresh failed: {identity.error}</p>
          )}
          <div className="flex gap-3">
            <PrimaryButton onClick={copy} disabled={!data}>Copy identity</PrimaryButton>
            <SmallButton onClick={signIn} disabled={!data || signingIn}>
              {signingIn ? "Signing in…" : "Sign in to MineDifferent"}
            </SmallButton>
          </div>
        </div>
      </section>
    </>
  );
}
