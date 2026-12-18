import { useEffect, useState } from "react";
import type * as React from "react";
import { AuthLayout } from "../components/layout/AuthLayout";
import { PrimaryButton } from "../components/controls/Button";
import { Checkbox } from "../components/controls/Checkbox";
import { Field } from "../components/controls/Input";
import { Textarea } from "../components/controls/Textarea";
import { PassFields } from "../components/PassFields";
import {
  normalizeSeed,
  validateConfirmPassphrase,
  validatePassphrase,
  validateSeed,
  validateSeedGroup,
} from "../lib/validation";
import { setContentProtected, walletApi } from "../lib/tauri";
import { useWalletStore } from "../store/walletStore";

export function CreateWallet() {
  const [seed, setSeed] = useState<string | null>(null);
  const [groups, setGroups] = useState<string[]>([]);
  const [ask, setAsk] = useState<number[]>([]);
  const setScreen = useWalletStore((state) => state.setScreen);
  const refreshState = useWalletStore((state) => state.refreshState);
  const goUnlocked = useWalletStore((state) => state.goUnlocked);
  const notify = useWalletStore((state) => state.notify);

  // Block screen capture while the seed is on screen; release it when the
  // confirmation flow ends or the screen unmounts.
  useEffect(() => {
    if (!seed) return;
    setContentProtected(true).catch(() => undefined);
    return () => {
      void setContentProtected(false).catch(() => undefined);
    };
  }, [seed]);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const pw = String(form.get("pw") ?? "");
    const pw2 = String(form.get("pw2") ?? "");
    const passphraseError = validatePassphrase(pw);
    if (passphraseError) return notify(passphraseError, "error");
    const confirmationError = validateConfirmPassphrase(pw, pw2);
    if (confirmationError) return notify(confirmationError, "error");
    try {
      const made = await walletApi.create(pw);
      const nextGroups = made.seed.match(/.{8}/g) ?? [];
      setSeed(made.seed);
      setGroups(nextGroups);
      setAsk([2 + Math.floor(Math.random() * 2), 5 + Math.floor(Math.random() * 2)]);
      await refreshState();
      notify("Wallet created.", "ok");
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), "error");
    }
  };

  if (seed) {
    const verify = async (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const a = String(form.get("a") ?? "").trim().toLowerCase();
      const b = String(form.get("b") ?? "").trim().toLowerCase();
      const aError = validateSeedGroup(a, groups[ask[0]]);
      if (aError) return notify(aError, "error");
      const bError = validateSeedGroup(b, groups[ask[1]]);
      if (bError) return notify(bError, "error");
      if (!form.get("ok")) return notify("Tick the box once the seed is written down.", "error");
      await goUnlocked();
    };
    return (
      <main className="mx-auto h-full max-w-[860px] overflow-y-auto p-8">
        <h1 className="font-display text-[64px] leading-none">Write down your seed</h1>
        <p className="mt-5 border-[3px] border-[#0b0b0b] bg-[#c7ff2e] p-4 font-medium">
          This seed is the only way to recover XID if this computer or passphrase is lost.
        </p>
        <div className="mt-6 grid grid-cols-4 border-[3px] border-[#0b0b0b] bg-white max-[700px]:grid-cols-2">
          {groups.map((group, index) => (
            <div key={index} className="border-b-2 border-r-2 border-[#0b0b0b] p-3">
              <i className="block font-mono text-[10px] text-[#4b5338] not-italic">{String(index + 1).padStart(2, "0")}</i>
              <b className="select-text font-mono text-lg">{group}</b>
            </div>
          ))}
        </div>
        <form onSubmit={verify} className="mt-6 grid gap-4 border-[3px] border-[#0b0b0b] bg-white p-5 shadow-[6px_6px_0_#0b0b0b]">
          <p>Type groups <b>{ask[0] + 1}</b> and <b>{ask[1] + 1}</b> from your copy.</p>
          <div className="grid grid-cols-2 gap-3 max-[700px]:grid-cols-1">
            <Field
              name="a"
              label={`Group ${ask[0] + 1}`}
              pattern="[0-9A-Fa-f]{8}"
              maxLength={8}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              validator={(value) => validateSeedGroup(value, groups[ask[0]])}
            />
            <Field
              name="b"
              label={`Group ${ask[1] + 1}`}
              pattern="[0-9A-Fa-f]{8}"
              maxLength={8}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              validator={(value) => validateSeedGroup(value, groups[ask[1]])}
            />
          </div>
          <Checkbox
            name="ok"
            required
            label="I wrote the seed down offline and understand nobody can recover it for me."
          />
          <PrimaryButton className="justify-self-start" type="submit">Open my wallet →</PrimaryButton>
        </form>
      </main>
    );
  }

  return (
    <AuthLayout eyebrow="New wallet" title={<><span>New</span><br /><span>seed</span></>} onBack={() => setScreen("welcome")}>
      <h2 className="font-display text-[40px]">Choose a passphrase</h2>
      <form onSubmit={submit} className="grid gap-4" autoComplete="off">
        <PassFields />
        <PrimaryButton className="justify-self-start" type="submit">Create wallet →</PrimaryButton>
      </form>
    </AuthLayout>
  );
}

export function RestoreWallet() {
  const setScreen = useWalletStore((state) => state.setScreen);
  const goUnlocked = useWalletStore((state) => state.goUnlocked);
  const notify = useWalletStore((state) => state.notify);
  const [seedInput, setSeedInput] = useState("");
  const [seedError, setSeedError] = useState("");
  const [seedTouched, setSeedTouched] = useState(false);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const seed = String(form.get("seed") ?? "");
    const pw = String(form.get("pw") ?? "");
    const pw2 = String(form.get("pw2") ?? "");
    const seedValidationError = validateSeed(seed);
    if (seedValidationError) return notify(seedValidationError, "error");
    const passphraseError = validatePassphrase(pw);
    if (passphraseError) return notify(passphraseError, "error");
    const confirmationError = validateConfirmPassphrase(pw, pw2);
    if (confirmationError) return notify(confirmationError, "error");
    try {
      await walletApi.restore(normalizeSeed(seed), pw);
      notify("Wallet restored.", "ok");
      await goUnlocked();
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), "error");
    }
  };

  return (
    <AuthLayout eyebrow="Restore" title={<><span>Bring your</span><br /><span>XID back</span></>} onBack={() => setScreen("welcome")}>
      <h2 className="font-display text-[40px]">Your seed</h2>
      <form onSubmit={submit} className="grid gap-4" autoComplete="off">
        <label className="grid gap-2">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em]">Seed (64 characters)</span>
          <Textarea
            name="seed"
            required
            value={seedInput}
            onChange={(event) => {
              const nextSeed = event.target.value;
              setSeedInput(nextSeed);
              if (seedTouched || seedError) setSeedError(validateSeed(nextSeed) ?? "");
            }}
            onBlur={() => {
              setSeedTouched(true);
              setSeedError(validateSeed(seedInput) ?? "");
            }}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-invalid={seedError ? "true" : undefined}
            aria-describedby={seedError ? "restore-seed-error" : undefined}
          />
          {seedError && <span id="restore-seed-error" className="font-mono text-[12px] font-semibold text-[#d6262f]">{seedError}</span>}
        </label>
        <PassFields />
        <PrimaryButton className="justify-self-start" type="submit">Restore wallet →</PrimaryButton>
      </form>
    </AuthLayout>
  );
}
