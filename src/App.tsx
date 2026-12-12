import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import type * as React from "react";
import "./App.css";

type WalletState = {
  file: string;
  exists: boolean;
  format: string;
  card: boolean;
  unlocked: boolean;
  settings: {
    theme: "system" | "light" | "dark";
    explorer: string;
    hrp: "xpa" | "txa";
    file: string;
  };
  identity_index: number;
  version: string;
  platform: string;
  card_software: boolean;
  seed_reveal: boolean | null;
  selftest: string;
};

type Screen = "boot" | "welcome" | "create" | "restore" | "unlock" | "shell";
type View = "overview" | "receive" | "send" | "coins" | "identity" | "settings";

async function call<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const response = await invoke<{ ok?: T; error?: string }>(name, args);
  if (response.error) throw new Error(response.error);
  return response.ok as T;
}

function XidMark({ className = "h-10 w-10" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 1024 1024" aria-hidden="true">
      <rect width="1024" height="1024" fill="#c7ff2e" />
      <path d="M763 782H631.5L511.8 595.2 391.7 782H261L422.7 535.2H322.5v-68.5h101.3L278.3 242h127.4L514 415.5 620.1 242h126.4L602.4 466.7h99.9v68.5H599.1Z" fill="#0b0b0b" />
    </svg>
  );
}

function App() {
  const [screen, setScreen] = useState<Screen>("boot");
  const [walletState, setWalletState] = useState<WalletState | null>(null);
  const [view, setView] = useState<View>("overview");
  const [toast, setToast] = useState<{ text: string; kind: "ok" | "error" } | null>(null);

  const refreshState = async () => {
    const next = await call<WalletState>("state");
    setWalletState(next);
    return next;
  };

  useEffect(() => {
    let mounted = true;
    refreshState()
      .then((next) => {
        if (!mounted) return;
        if (next.selftest !== "ok") setScreen("welcome");
        else if (!next.exists) setScreen("welcome");
        else if (!next.unlocked) setScreen("unlock");
        else setScreen("shell");
      })
      .catch((error) => {
        if (!mounted) return;
        setToast({ text: error instanceof Error ? error.message : String(error), kind: "error" });
        setScreen("welcome");
      });
    return () => {
      mounted = false;
    };
  }, []);

  const notify = (text: string, kind: "ok" | "error" = "ok") => {
    setToast({ text, kind });
    window.setTimeout(() => setToast(null), kind === "error" ? 7000 : 3500);
  };

  const goUnlocked = async () => {
    const next = await refreshState();
    setWalletState(next);
    setScreen("shell");
  };

  const theme = walletState?.settings.theme ?? "system";
  useEffect(() => {
    const dark =
      theme === "dark" ||
      (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
  }, [theme]);

  if (!walletState || screen === "boot") {
    return (
      <main className="grid h-full place-content-center gap-5 bg-[#f2f4ea] text-[#0b0b0b]">
        <div className="mx-auto h-[72px] w-[72px] border-[3px] border-[#0b0b0b] bg-[#c7ff2e] shadow-[6px_6px_0_#0b0b0b]" />
        <p className="font-mono text-sm">Opening the wallet…</p>
      </main>
    );
  }

  const props = { walletState, setWalletState, refreshState, notify, setScreen, goUnlocked };

  return (
    <div className="h-full bg-[#f2f4ea] text-[#0b0b0b]">
      {screen === "welcome" && <Welcome {...props} setView={setView} />}
      {screen === "create" && <CreateWallet {...props} />}
      {screen === "restore" && <RestoreWallet {...props} />}
      {screen === "unlock" && <UnlockWallet {...props} />}
      {screen === "shell" && (
        <WalletShell
          walletState={walletState}
          setWalletState={setWalletState}
          refreshState={refreshState}
          notify={notify}
          setScreen={setScreen}
          view={view}
          setView={setView}
        />
      )}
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

type SharedProps = {
  walletState: WalletState;
  setWalletState: (value: WalletState) => void;
  refreshState: () => Promise<WalletState>;
  notify: (text: string, kind?: "ok" | "error") => void;
  setScreen: (screen: Screen) => void;
  goUnlocked?: () => Promise<void>;
};

function Welcome({
  setScreen,
  refreshState,
  setWalletState,
  notify,
}: SharedProps & { setView: (view: View) => void }) {
  const openAnother = async () => {
    try {
      await call<string | null>("choose_wallet_file");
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
          <h1 className="font-display text-[150px] leading-[0.82] max-[1000px]:text-[96px]">XID<br />Wallet</h1>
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

function Choice({
  title,
  detail,
  lime = false,
  onClick,
}: {
  title: string;
  detail: string;
  lime?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`grid gap-1 border-[3px] border-[#0b0b0b] p-[18px] text-left shadow-[6px_6px_0_#0b0b0b] ${
        lime ? "bg-[#c7ff2e] text-[#0b0b0b]" : "bg-white text-[#0b0b0b]"
      }`}
    >
      <b className="font-display text-[26px]">{title}</b>
      <span className="text-sm text-[#4b5338]">{detail}</span>
    </button>
  );
}

function PassFields({ prefix = "" }: { prefix?: string }) {
  return (
    <>
      <label className="grid gap-2">
        <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em]">Passphrase</span>
        <input name={`${prefix}pw`} type="password" minLength={8} required autoComplete="new-password" className="w-full border-[3px] border-[#0b0b0b] bg-[#f2f4ea] px-3 py-3 font-mono" />
        <span className="text-xs text-[#4b5338]">At least 8 characters. It encrypts the wallet file on this computer.</span>
      </label>
      <label className="grid gap-2">
        <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em]">Confirm passphrase</span>
        <input name={`${prefix}pw2`} type="password" required autoComplete="new-password" className="w-full border-[3px] border-[#0b0b0b] bg-[#f2f4ea] px-3 py-3 font-mono" />
      </label>
    </>
  );
}

function CreateWallet({ setScreen, refreshState, goUnlocked, notify }: SharedProps) {
  const [seed, setSeed] = useState<string | null>(null);
  const [groups, setGroups] = useState<string[]>([]);
  const [ask, setAsk] = useState<number[]>([]);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const pw = String(form.get("pw") ?? "");
    const pw2 = String(form.get("pw2") ?? "");
    if (pw.length < 8) return notify("Use a passphrase of at least 8 characters.", "error");
    if (pw !== pw2) return notify("The two passphrases are different.", "error");
    try {
      const made = await call<{ seed: string }>("create", { passphrase: pw });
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
      if (a !== groups[ask[0]] || b !== groups[ask[1]]) {
        return notify("Those groups do not match the seed. Check your copy.", "error");
      }
      if (!form.get("ok")) return notify("Tick the box once the seed is written down.", "error");
      await goUnlocked?.();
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
              <b className="font-mono text-lg">{group}</b>
            </div>
          ))}
        </div>
        <form onSubmit={verify} className="mt-6 grid gap-4 border-[3px] border-[#0b0b0b] bg-white p-5 shadow-[6px_6px_0_#0b0b0b]">
          <p>Type groups <b>{ask[0] + 1}</b> and <b>{ask[1] + 1}</b> from your copy.</p>
          <div className="grid grid-cols-2 gap-3 max-[700px]:grid-cols-1">
            <Field name="a" label={`Group ${ask[0] + 1}`} />
            <Field name="b" label={`Group ${ask[1] + 1}`} />
          </div>
          <label className="flex items-start gap-2">
            <input type="checkbox" name="ok" className="mt-1 h-5 w-5" />
            <span>I wrote the seed down offline and understand nobody can recover it for me.</span>
          </label>
          <button className="primaryButton justify-self-start" type="submit">Open my wallet →</button>
        </form>
      </main>
    );
  }

  return (
    <AuthLayout eyebrow="New wallet" title={<><span>New</span><br /><span>seed</span></>} onBack={() => setScreen("welcome")}>
      <h2 className="font-display text-[40px]">Choose a passphrase</h2>
      <form onSubmit={submit} className="grid gap-4" autoComplete="off">
        <PassFields />
        <button className="primaryButton justify-self-start" type="submit">Create wallet →</button>
      </form>
    </AuthLayout>
  );
}

function RestoreWallet({ setScreen, goUnlocked, notify }: SharedProps) {
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const seed = String(form.get("seed") ?? "");
    const pw = String(form.get("pw") ?? "");
    const pw2 = String(form.get("pw2") ?? "");
    if (pw.length < 8) return notify("Use a passphrase of at least 8 characters.", "error");
    if (pw !== pw2) return notify("The two passphrases are different.", "error");
    try {
      await call("restore", { seed, passphrase: pw });
      notify("Wallet restored.", "ok");
      await goUnlocked?.();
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
          <textarea name="seed" required className="min-h-24 resize-none border-[3px] border-[#0b0b0b] bg-[#f2f4ea] p-3 font-mono" />
        </label>
        <PassFields />
        <button className="primaryButton justify-self-start" type="submit">Restore wallet →</button>
      </form>
    </AuthLayout>
  );
}

function AuthLayout({
  eyebrow,
  title,
  onBack,
  children,
}: {
  eyebrow: string;
  title: React.ReactNode;
  onBack: () => void;
  children: React.ReactNode;
}) {
  return (
    <main className="grid h-full grid-cols-[minmax(0,1fr)_460px] max-[1000px]:grid-cols-1 max-[1000px]:overflow-y-auto">
      <section className="flex flex-col justify-between border-r-[3px] border-[#0b0b0b] bg-[#0b0b0b] p-11 text-[#c7ff2e] max-[1000px]:border-r-0 max-[1000px]:border-b-[3px]">
        <span className="self-start bg-[#c7ff2e] px-2 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0b0b0b]">{eyebrow}</span>
        <h1 className="font-display text-[150px] leading-[0.82] max-[1000px]:text-[96px]">{title}</h1>
        <span />
      </section>
      <section className="flex flex-col gap-[18px] overflow-y-auto p-10">
        <button className="self-start underline underline-offset-4 font-mono text-xs uppercase" onClick={onBack}>← Back</button>
        {children}
      </section>
    </main>
  );
}

function UnlockWallet({ walletState, setWalletState, refreshState, setScreen, goUnlocked, notify }: SharedProps) {
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await call("unlock", { passphrase: String(form.get("pw") ?? "") });
      await goUnlocked?.();
      notify("Wallet unlocked.", "ok");
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), "error");
    }
  };
  const openAnother = async () => {
    await call("choose_wallet_file");
    const next = await refreshState();
    setWalletState(next);
  };
  return (
    <main className="grid h-full grid-cols-[minmax(0,1fr)_460px] max-[1000px]:grid-cols-1 max-[1000px]:overflow-y-auto">
      <section className="flex flex-col justify-between border-r-[3px] border-[#0b0b0b] bg-[#0b0b0b] p-11 text-[#c7ff2e]">
        <span className="self-start bg-[#c7ff2e] px-2 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0b0b0b]">Locked</span>
        <h1 className="font-display text-[150px] leading-[0.82]">XID<br />Wallet</h1>
        <div className="font-mono text-xs uppercase">{walletState.settings.hrp === "xpa" ? "Mainnet" : "Testnet"} · {walletState.settings.explorer.replace(/^https?:\/\//, "")}</div>
      </section>
      <section className="flex flex-col gap-[18px] p-10">
        <h2 className="font-display text-[40px]">Unlock</h2>
        <p className="break-all font-mono text-xs text-[#4b5338]">{walletState.file}</p>
        <form onSubmit={submit} className="grid gap-4">
          <label className="grid gap-2">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em]">Passphrase</span>
            <input name="pw" type="password" required autoComplete="current-password" className="border-[3px] border-[#0b0b0b] bg-[#f2f4ea] px-3 py-3 font-mono" />
          </label>
          <button className="primaryButton justify-self-start" type="submit">Unlock →</button>
        </form>
        <div className="flex gap-4">
          <button className="underline underline-offset-4 font-mono text-xs uppercase" onClick={openAnother}>Open another wallet file</button>
          <button className="underline underline-offset-4 font-mono text-xs uppercase" onClick={() => setScreen("welcome")}>New or restored wallet</button>
        </div>
      </section>
    </main>
  );
}

function WalletShell({
  walletState,
  setWalletState,
  refreshState,
  notify,
  setScreen,
  view,
  setView,
}: {
  walletState: WalletState;
  setWalletState: (value: WalletState) => void;
  refreshState: () => Promise<WalletState>;
  notify: (text: string, kind?: "ok" | "error") => void;
  setScreen: (screen: Screen) => void;
  view: View;
  setView: (view: View) => void;
}) {
  const nav: [View, string][] = [
    ["overview", "Overview"],
    ["receive", "Receive"],
    ["send", "Send"],
    ["coins", "Coins"],
    ["identity", "Identity"],
    ["settings", "Settings"],
  ];
  const lock = async () => {
    await call("lock");
    const next = await refreshState();
    setWalletState(next);
    setScreen("unlock");
  };

  const props = { walletState, setWalletState, refreshState, notify, setScreen };

  return (
    <div className="grid h-full grid-cols-[248px_minmax(0,1fr)] max-[880px]:grid-cols-[210px_minmax(0,1fr)]">
      <aside className="flex min-h-0 flex-col border-r-[3px] border-[#0b0b0b] bg-[#f2f4ea]">
        <div className="flex items-center gap-3 border-b-[3px] border-[#0b0b0b] p-[18px]">
          <XidMark className="h-[38px] w-[38px] border-[3px] border-[#0b0b0b]" />
          <div>
            <b className="block font-display text-[26px] leading-[0.9]">XID Wallet</b>
            <span className="mt-1 block font-mono text-[10px] uppercase tracking-widest text-[#4b5338]">
              {walletState.settings.hrp === "xpa" ? "Mainnet" : "Testnet"} · v{walletState.version}
            </span>
          </div>
        </div>
        <nav className="flex flex-1 flex-col py-2">
          {nav.map(([key, label]) => (
            <button
              key={key}
              onClick={() => setView(key)}
              className={`border-l-[6px] px-[18px] py-[14px] text-left font-mono text-[13px] font-semibold uppercase tracking-[0.12em] ${
                view === key
                  ? "border-[#0b0b0b] bg-[#c7ff2e] text-[#0b0b0b]"
                  : "border-transparent text-[#0b0b0b] hover:bg-[#e3e8d3]"
              }`}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className="grid gap-3 border-t-[3px] border-[#0b0b0b] p-[18px]">
          <button className="smallButton" onClick={lock}>Lock wallet</button>
        </div>
      </aside>
      <main className="min-h-0 overflow-y-auto">
        <div className="mx-auto grid max-w-[1080px] gap-6 p-[30px_36px_48px]">
          {view === "overview" && <Overview {...props} />}
          {view === "receive" && <Receive {...props} />}
          {view === "send" && <Send {...props} />}
          {view === "coins" && <Coins {...props} />}
          {view === "identity" && <Identity {...props} />}
          {view === "settings" && <Settings {...props} />}
        </div>
      </main>
    </div>
  );
}

function PageHead({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <h1 className="font-display text-[64px] leading-none">{title}</h1>
      {children}
    </div>
  );
}

function Overview(props: SharedProps) {
  const [balance, setBalance] = useState<any>(null);
  const [error, setError] = useState("");
  const load = async () => {
    setError("");
    try {
      setBalance(await call<any>("balance", { index: 0 }));
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
    }
  };
  useEffect(() => {
    load();
  }, []);
  const copy = async (text: string) => {
    try {
      await call("copy", { text });
      props.notify("Address copied.", "ok");
    } catch (error) {
      props.notify(error instanceof Error ? error.message : String(error), "error");
    }
  };
  return (
    <>
      <PageHead title="Overview"><button className="smallButton" onClick={load}>Refresh</button></PageHead>
      {error ? (
        <div className="grid gap-3 border-[3px] border-[#0b0b0b] bg-white p-5">
          <b className="font-display text-2xl">Balance unavailable</b>
          <p>{error}</p>
          <button className="smallButton justify-self-start" onClick={load}>Try again</button>
        </div>
      ) : (
        <section className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] border-[3px] border-[#0b0b0b] bg-white shadow-[6px_6px_0_#0b0b0b] max-[1000px]:grid-cols-1">
          <div className="border-r-[3px] border-[#0b0b0b] bg-[#c7ff2e] p-6 max-[1000px]:border-r-0 max-[1000px]:border-b-[3px]">
            <span className="inline-block bg-[#0b0b0b] px-2 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#c7ff2e]">Balance</span>
            <div className="mt-4 flex flex-wrap items-baseline gap-3">
              <b className="font-display text-[92px] leading-[0.85]">{balance?.balance ?? "…"}</b>
              <span className="font-mono text-[22px] font-bold">XID</span>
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
                <dt className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#4b5338]">{label}</dt>
                <dd className="font-display text-[26px]">{value ?? "…"}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {balance && (
        <section className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 border-[3px] border-[#0b0b0b] bg-white p-4 shadow-[6px_6px_0_#0b0b0b]">
          <span className="inline-block bg-[#0b0b0b] px-2 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#c7ff2e]">Address</span>
          <span className="break-all font-mono text-sm">{balance.address}</span>
          <button className="smallButton" onClick={() => copy(balance.address)}>Copy</button>
        </section>
      )}
      <p className="max-w-[72ch] text-[13.5px] text-[#4b5338]">
        Mined coins become spendable after 1,000 blocks. Balances come from {props.walletState.settings.explorer.replace(/^https?:\/\//, "")}; your keys and signing stay on this computer.
      </p>
    </>
  );
}

function Receive(props: SharedProps) {
  const [receive, setReceive] = useState<any>(null);
  useEffect(() => {
    call<any>("receive", { index: 0 }).then(setReceive).catch((error) => props.notify(error.message, "error"));
  }, []);
  const copy = async (text: string) => {
    await call("copy", { text });
    props.notify("Address copied.", "ok");
  };
  return (
    <>
      <PageHead title="Receive" />
      <section className="grid grid-cols-[300px_minmax(0,1fr)] border-[3px] border-[#0b0b0b] bg-white shadow-[6px_6px_0_#0b0b0b] max-[1000px]:grid-cols-1">
        <div className="grid place-items-center border-r-[3px] border-[#0b0b0b] bg-white p-6 max-[1000px]:border-r-0 max-[1000px]:border-b-[3px]" dangerouslySetInnerHTML={{ __html: receive?.qr ?? "…" }} />
        <div className="grid content-start gap-4 p-6">
          <span className="inline-block w-fit bg-[#0b0b0b] px-2 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#c7ff2e]">Your XID address</span>
          <p className="break-all font-mono text-sm">{receive?.address ?? "…"}</p>
          <button className="primaryButton justify-self-start" onClick={() => receive && copy(receive.address)}>Copy address</button>
          <details>
            <summary className="cursor-pointer font-mono text-xs uppercase">Older single-leaf form</summary>
            <p className="mt-3 break-all font-mono text-sm">{receive?.carried_address}</p>
          </details>
        </div>
      </section>
    </>
  );
}

function Send(props: SharedProps) {
  const [preview, setPreview] = useState<any>(null);
  const [sent, setSent] = useState<any>(null);
  const [values, setValues] = useState({ to: "", amount: "" });
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);

  const review = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setSent(null);
    setSure(false);
    try {
      const result = await call<any>("send_preview", { destination: values.to, amount: values.amount, index: 0 });
      setPreview(result);
    } catch (error) {
      props.notify(error instanceof Error ? error.message : String(error), "error");
    } finally {
      setBusy(false);
    }
  };
  const sendNow = async () => {
    setBusy(true);
    try {
      const result = await call<any>("send", { destination: values.to, amount: values.amount, index: 0 });
      setSent(result);
      props.notify("Sent. It confirms in the next blocks.", "ok");
    } catch (error) {
      props.notify(error instanceof Error ? error.message : String(error), "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <PageHead title="Send" />
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] items-start gap-6 max-[1000px]:grid-cols-1">
        <form onSubmit={review} className="grid gap-4 border-[3px] border-[#0b0b0b] bg-white p-6 shadow-[6px_6px_0_#0b0b0b]">
          <Field name="to" label="To (XID address)" value={values.to} onChange={(value) => setValues((old) => ({ ...old, to: value }))} placeholder={`${props.walletState.settings.hrp}1r…`} />
          <Field name="amount" label="Amount" value={values.amount} onChange={(value) => setValues((old) => ({ ...old, amount: value }))} placeholder="0.00000000" />
          <button className="primaryButton justify-self-start" type="submit" disabled={busy}>{busy ? "Checking…" : "Review →"}</button>
          <p className="max-w-[72ch] text-[13.5px] text-[#4b5338]">Review prepares the transaction on this computer. Nothing is sent until you press Send.</p>
        </form>
        {preview && (
          <section className="border-[3px] border-[#0b0b0b] bg-white shadow-[6px_6px_0_#0b0b0b]">
            {sent ? (
              <>
                <h3 className="p-5 font-display text-[30px]">Sent</h3>
                <div className="grid gap-2 border-y-[3px] border-[#0b0b0b] p-5">
                  <div className="flex justify-between"><span>Amount</span><b>{values.amount} XID</b></div>
                  <div className="flex justify-between"><span>Fee</span><b>{sent.fee} XID</b></div>
                  <div className="break-all"><span>Transaction</span><b className="ml-2 font-mono text-xs">{sent.txid}</b></div>
                </div>
              </>
            ) : (
              <>
                <h3 className="p-5 font-display text-[30px]">Check before sending</h3>
                <dl className="border-y-[3px] border-[#0b0b0b]">
                  {[
                    ["To", values.to],
                    ["Amount", `${values.amount} XID`],
                    ["Network fee", `${preview.fee} XID`],
                    ["Change back to you", `${preview.change} XID`],
                    ["Size", `${preview.vsize} vB · ${preview.inputs} inputs`],
                    ["Balance now", `${preview.balance_before} XID`],
                    ["Balance after", `${preview.balance_after} XID`],
                  ].map(([label, value]) => (
                    <div key={label} className="flex justify-between gap-3 border-b-2 border-[#0b0b0b] px-5 py-3 last:border-b-0">
                      <dt className="font-mono text-[11px] font-semibold uppercase text-[#4b5338]">{label}</dt>
                      <dd className="break-all text-right font-mono text-sm">{value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="grid gap-3 p-5">
                  <label className="flex items-start gap-2">
                    <input type="checkbox" checked={sure} onChange={(event) => setSure(event.target.checked)} className="mt-1 h-5 w-5" />
                    <span>Send {values.amount} XID to this address. Sent XID cannot be called back.</span>
                  </label>
                  <button className="dangerButton justify-self-start" disabled={!sure || busy} onClick={sendNow}>{busy ? "Signing and sending…" : "Send now"}</button>
                </div>
              </>
            )}
          </section>
        )}
      </div>
    </>
  );
}

function Coins(props: SharedProps) {
  const [rows, setRows] = useState<any[]>([]);
  const [address, setAddress] = useState("");
  useEffect(() => {
    Promise.all([
      call<any[]>("coins", { index: 0 }),
      call<any>("receive", { index: 0 }),
    ]).then(([coins, receive]) => {
      setRows(coins);
      setAddress(receive.address);
    }).catch((error) => props.notify(error.message, "error"));
  }, []);
  const openHistory = () => call("open_url", { url: `${props.walletState.settings.explorer.replace(/\/$/, "")}/address/${address}` }).catch((error) => props.notify(error.message, "error"));
  return (
    <>
      <PageHead title="Coins"><button className="smallButton" onClick={openHistory}>Full history on the explorer</button></PageHead>
      {rows.length ? (
        <table className="w-full border-[3px] border-[#0b0b0b] bg-white shadow-[6px_6px_0_#0b0b0b]">
          <thead className="bg-[#0b0b0b] text-[#c7ff2e]">
            <tr>{["Transaction", "Height", "Confirmations", "Kind", "Amount"].map((label) => <th key={label} className="p-3 text-left font-mono text-[11px] uppercase">{label}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={`${row.txid}:${row.vout}`} className="border-t-2 border-[#0b0b0b]">
                <td className="p-3 font-mono text-xs">{row.txid.slice(0, 12)}…:{row.vout}</td>
                <td className="p-3 font-mono text-xs">{row.height ?? "–"}</td>
                <td className="p-3 font-mono text-xs">{row.confirmations}</td>
                <td className="p-3 font-mono text-xs">{row.spendable ? "Spendable" : `${row.blocks_to_maturity ?? 0} blocks to go`}</td>
                <td className="p-3 text-right font-mono text-xs font-bold">{row.amount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="border-[3px] border-[#0b0b0b] bg-white p-7 text-center shadow-[6px_6px_0_#0b0b0b]">No coins yet. Share your address from Receive.</div>
      )}
    </>
  );
}

function Identity(props: SharedProps) {
  const [identity, setIdentity] = useState<any>(null);
  useEffect(() => {
    call<any>("identity").then(setIdentity).catch((error) => props.notify(error.message, "error"));
  }, []);
  const copy = async () => {
    await call("copy", { text: identity.identity });
    props.notify("Identity copied.", "ok");
  };
  const signIn = async () => {
    try {
      await call("forum_signin");
    } catch (error) {
      props.notify(error instanceof Error ? error.message : String(error), "error");
    }
  };
  return (
    <>
      <PageHead title="Identity" />
      <section className="grid grid-cols-[300px_minmax(0,1fr)] border-[3px] border-[#0b0b0b] bg-white shadow-[6px_6px_0_#0b0b0b] max-[1000px]:grid-cols-1">
        <div className="grid place-items-center border-r-[3px] border-[#0b0b0b] bg-[#0b0f1a] p-6 max-[1000px]:border-r-0 max-[1000px]:border-b-[3px]">
          <XidMark className="h-[180px] w-[180px] border-[3px] border-[#c7ff2e]" />
        </div>
        <div className="grid content-start gap-4 p-6">
          <span className="inline-block w-fit bg-[#0b0b0b] px-2 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#c7ff2e]">Your XID identity</span>
          <h3 className="font-display text-[30px]">Key number 100,000,000</h3>
          <p className="break-all font-mono text-sm">{identity?.identity ?? "…"}</p>
          <div className="flex gap-3">
            <button className="primaryButton" onClick={copy} disabled={!identity}>Copy identity</button>
            <button className="smallButton" onClick={signIn}>Sign in to MineDifferent</button>
          </div>
        </div>
      </section>
    </>
  );
}

function Settings(props: SharedProps) {
  const [settings, setSettings] = useState(props.walletState.settings);
  const [seedPass, setSeedPass] = useState("");
  const [seed, setSeed] = useState("");

  const setSetting = async (key: "theme" | "hrp" | "explorer", value: string) => {
    try {
      const next = await call<typeof settings>("set_setting", { key, value });
      setSettings(next);
      const walletState = await props.refreshState();
      props.setWalletState(walletState);
      if (key === "hrp") window.location.reload();
    } catch (error) {
      props.notify(error instanceof Error ? error.message : String(error), "error");
    }
  };
  const revealSeed = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      setSeed(await call<string>("reveal_seed", { passphrase: seedPass }));
      setSeedPass("");
    } catch (error) {
      props.notify(error instanceof Error ? error.message : String(error), "error");
    }
  };
  const backup = async () => {
    try {
      const result = await call<{ backup: string }>("backup");
      props.notify(`Backed up to ${result.backup}`, "ok");
    } catch (error) {
      props.notify(error instanceof Error ? error.message : String(error), "error");
    }
  };
  const openAnother = async () => {
    await call("choose_wallet_file");
    props.refreshState();
  };
  return (
    <>
      <PageHead title="Settings" />
      <section className="border-[3px] border-[#0b0b0b] bg-white shadow-[6px_6px_0_#0b0b0b]">
        <SettingRow title="Look">
          <Segment options={[["system", "System"], ["light", "Day"], ["dark", "Night"]]} value={settings.theme} onChange={(value) => setSetting("theme", value)} />
        </SettingRow>
        <SettingRow title="Network">
          <Segment options={[["xpa", "Mainnet"], ["txa", "Testnet"]]} value={settings.hrp} onChange={(value) => setSetting("hrp", value)} />
        </SettingRow>
        <SettingRow title="Explorer">
          <form className="grid gap-3" onSubmit={(event) => { event.preventDefault(); setSetting("explorer", settings.explorer); }}>
            <Field name="explorer" label="Balances, fees and sending go through" value={settings.explorer} onChange={(value) => setSettings((old) => ({ ...old, explorer: value }))} />
            <button className="smallButton justify-self-start" type="submit">Save</button>
          </form>
        </SettingRow>
        <SettingRow title="Wallet file">
          <p className="break-all font-mono text-sm">{props.walletState.file}</p>
          <div className="mt-3 flex gap-3">
            <button className="smallButton" onClick={backup}>Back up the file</button>
            <button className="smallButton" onClick={openAnother}>Open another</button>
          </div>
        </SettingRow>
        <SettingRow title="Seed">
          <form className="grid gap-3" onSubmit={revealSeed}>
            <Field name="seed-pass" label="Passphrase, to show the seed" type="password" value={seedPass} onChange={setSeedPass} />
            <button className="dangerButton justify-self-start" type="submit" disabled={!seedPass}>Show seed</button>
          </form>
          {seed && <p className="mt-4 break-all border-[3px] border-[#0b0b0b] p-3 font-mono">{seed}</p>}
        </SettingRow>
        <SettingRow title="About">
          <p className="text-[13.5px] text-[#4b5338]">XID Wallet {props.walletState.version}. Open source, MIT licence. Wallet operations use xcoin-wallet-rust.</p>
        </SettingRow>
      </section>
    </>
  );
}

function SettingRow({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[220px_minmax(0,1fr)] gap-5 border-b-2 border-[#0b0b0b] p-[18px_20px] last:border-b-0 max-[800px]:grid-cols-1">
      <h3 className="font-display text-[22px]">{title}</h3>
      <div>{children}</div>
    </div>
  );
}

function Segment({ options, value, onChange }: { options: [string, string][]; value: string; onChange: (value: string) => void }) {
  return (
    <div className="inline-flex border-[3px] border-[#0b0b0b]">
      {options.map(([key, label]) => (
        <button
          key={key}
          onClick={() => onChange(key)}
          className={`border-r-2 border-[#0b0b0b] px-3 py-2 font-mono text-xs uppercase last:border-r-0 ${value === key ? "bg-[#c7ff2e] text-[#0b0b0b]" : "bg-white text-[#0b0b0b]"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function Field({
  name,
  label,
  value,
  onChange,
  placeholder,
  type = "text",
}: {
  name: string;
  label: string;
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  type?: string;
}) {
  return (
    <label className="grid gap-2">
      <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em]">{label}</span>
      <input
        name={name}
        type={type}
        value={value}
        onChange={(event) => onChange?.(event.target.value)}
        placeholder={placeholder}
        className="w-full border-[3px] border-[#0b0b0b] bg-[#f2f4ea] px-3 py-3 font-mono"
        required={name !== "explorer"}
      />
    </label>
  );
}

export default App;
