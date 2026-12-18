import { useEffect, useState } from "react";
import type * as React from "react";
import { DangerButton, PrimaryButton } from "../components/controls/Button";
import { Checkbox } from "../components/controls/Checkbox";
import { Field } from "../components/controls/Input";
import { PageHead } from "../components/PageHead";
import { validateAddress, validateAmount, validateCheckbox, validateUnlockPassphrase } from "../lib/validation";
import { paymentApi, walletApi } from "../lib/tauri";
import { useWalletStore } from "../store/walletStore";
import type { SendPreview, SentData } from "../types/wallet";

export function Send({ active = false }: { active?: boolean }) {
  const walletState = useWalletStore((state) => state.walletState);
  const overview = useWalletStore((state) => state.overview);
  const notify = useWalletStore((state) => state.notify);
  const refreshOverview = useWalletStore((state) => state.refreshOverview);
  const refreshCoins = useWalletStore((state) => state.refreshCoins);
  const [preview, setPreview] = useState<SendPreview | null>(null);
  const [sent, setSent] = useState<SentData | null>(null);
  const [values, setValues] = useState({ to: "", amount: "", password: "" });
  const [passwordOk, setPasswordOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const networkPrefix = walletState?.settings.hrp === "txa" ? "txa" : "xpa";

  useEffect(() => {
    if (active) {
      setPasswordOk(false);
      setPreview(null);
      setSent(null);
      setSure(false);
      void refreshOverview();
    }
  }, [active, refreshOverview]);

  const review = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const addressError = validateAddress(values.to, networkPrefix);
    if (addressError) return notify(addressError, "error");
    const amountError = validateAmount(values.amount);
    if (amountError) return notify(amountError, "error");
    setBusy(true);
    setSent(null);
    setSure(false);
    try {
      if (!passwordOk) {
        const passwordError = validateUnlockPassphrase(values.password);
        if (passwordError) return notify(passwordError, "error");
        await walletApi.checkPassphrase(values.password);
        setValues((old) => ({ ...old, password: "" }));
        setPasswordOk(true);
      }
      const result = await paymentApi.previewSend(values.to, values.amount);
      setPreview(result);
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), "error");
    } finally {
      setBusy(false);
    }
  };

  const sendNow = async () => {
    if (busy) return;
    const addressError = validateAddress(values.to, networkPrefix);
    if (addressError) return notify(addressError, "error");
    const amountError = validateAmount(values.amount);
    if (amountError) return notify(amountError, "error");
    const confirmationError = validateCheckbox(sure, "Confirm the address and amount before sending.");
    if (confirmationError) return notify(confirmationError, "error");
    setBusy(true);
    try {
      const result = await paymentApi.send(values.to, values.amount);
      setSent(result);
      notify("Sent. It confirms in the next blocks.", "ok");
      setPasswordOk(false);
      await Promise.all([refreshOverview(), refreshCoins()]);
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHead title="Send" />
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] items-start gap-6 max-[1000px]:grid-cols-1">
        <form onSubmit={review} className="grid gap-4 border-[3px] border-[#0b0b0b] bg-white p-6 shadow-[6px_6px_0_#0b0b0b]">
          <Field
            name="to"
            label="To (XID address)"
            value={values.to}
            onChange={(value) => {
              setValues((old) => ({ ...old, to: value }));
              setPasswordOk(false);
              setPreview(null);
              setSent(null);
              setSure(false);
            }}
            placeholder={`${walletState?.settings.hrp ?? "xpa"}1r…`}
            maxLength={256}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            validator={(value) => validateAddress(value, networkPrefix)}
          />
          <Field
            name="amount"
            label="Amount"
            value={values.amount}
            onChange={(value) => {
              setValues((old) => ({ ...old, amount: value }));
              setPasswordOk(false);
              setPreview(null);
              setSent(null);
              setSure(false);
            }}
            placeholder="0.00000000"
            inputMode="decimal"
            maxLength={32}
            validator={validateAmount}
            hint={
              overview.data
                ? `Available now: ${overview.data.spendable} XID`
                : undefined
            }
          />
          {!passwordOk && (
            <Field
              name="password"
              label="Wallet password"
              type="password"
              value={values.password}
              onChange={(value) => setValues((old) => ({ ...old, password: value }))}
              autoComplete="current-password"
              validator={validateUnlockPassphrase}
            />
          )}
          <PrimaryButton className="justify-self-start" type="submit" disabled={busy}>
            {busy ? "Checking…" : "Review →"}
          </PrimaryButton>
          <p className="max-w-[72ch] text-[13.5px] text-[#4b5338]">
            Review prepares the transaction on this computer. Nothing is sent until you press Send.
          </p>
        </form>
        {preview && (
          <section className="border-[3px] border-[#0b0b0b] bg-white shadow-[6px_6px_0_#0b0b0b]">
            {sent ? (
              <>
                <h3 className="p-5 font-display text-[30px]">Sent</h3>
                <div className="grid gap-2 border-y-[3px] border-[#0b0b0b] p-5">
                  <div className="flex justify-between"><span className="select-none">Amount</span><b className="select-text">{sent.amount} XID</b></div>
                  <div className="flex justify-between"><span className="select-none">Fee</span><b className="select-text">{sent.fee} XID</b></div>
                  <div className="break-all"><span className="select-none">Transaction</span><b className="select-text ml-2 font-mono text-xs">{sent.txid}</b></div>
                </div>
              </>
            ) : (
              <>
                <h3 className="p-5 font-display text-[30px]">Check before sending</h3>
                <dl className="border-y-[3px] border-[#0b0b0b]">
                  {[
                    ["To", values.to],
                    ["Amount", `${preview.amount} XID`],
                    ["Network fee", `${preview.fee} XID`],
                    ["Change back to you", `${preview.change} XID`],
                    ["Size", `${preview.vsize} vB · ${preview.inputs} inputs`],
                    ["Balance now", `${preview.balance_before} XID`],
                    ["Balance after", `${preview.balance_after} XID`],
                  ].map(([label, value]) => (
                    <div key={label} className="flex justify-between gap-3 border-b-2 border-[#0b0b0b] px-5 py-3 last:border-b-0">
                      <dt className="font-mono text-[11px] font-semibold uppercase text-[#4b5338]">{label}</dt>
                      <dd className="select-text break-all text-right font-mono text-sm">{value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="grid gap-3 p-5">
                  <Checkbox
                    required
                    checked={sure}
                    disabled={busy}
                    onChange={(event) => setSure(event.target.checked)}
                    label={`Send ${preview.amount} XID to this address. Sent XID cannot be called back.`}
                  />
                  <DangerButton className="justify-self-start" disabled={!sure || busy} onClick={sendNow}>
                    {busy ? "Signing and sending…" : "Send now"}
                  </DangerButton>
                </div>
              </>
            )}
          </section>
        )}
      </div>
    </>
  );
}
