import { useEffect, useState } from "react";
import type * as React from "react";
import { Field, PageHead, Segment, SettingRow } from "../components/UI";
import { walletApi } from "../lib/tauri";
import { useWalletStore } from "../store/walletStore";
import type { WalletSettings } from "../types/wallet";

export function Settings() {
  const walletState = useWalletStore((state) => state.walletState);
  const refreshState = useWalletStore((state) => state.refreshState);
  const notify = useWalletStore((state) => state.notify);
  const [settings, setSettings] = useState<WalletSettings>(
    walletState?.settings ?? {
      theme: "system",
      explorer: "",
      hrp: "xpa",
      file: "",
    },
  );
  const [seedPass, setSeedPass] = useState("");
  const [seed, setSeed] = useState("");
  const [systemIsNight, setSystemIsNight] = useState(
    () => window.matchMedia("(prefers-color-scheme: dark)").matches,
  );

  useEffect(() => {
    if (walletState) setSettings(walletState.settings);
  }, [walletState]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const updateSystemTheme = () => setSystemIsNight(media.matches);
    media.addEventListener("change", updateSystemTheme);
    return () => media.removeEventListener("change", updateSystemTheme);
  }, []);

  const setSetting = async (key: "theme" | "hrp" | "explorer", value: string) => {
    try {
      const next = await walletApi.updateSetting(key, value);
      setSettings(next);
      await refreshState();
      if (key === "hrp") window.location.reload();
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), "error");
    }
  };

  const revealSeed = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      setSeed(await walletApi.revealSeed(seedPass));
      setSeedPass("");
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), "error");
    }
  };

  const backup = async () => {
    try {
      const result = await walletApi.backup();
      notify(`Backed up to ${result.backup}`, "ok");
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), "error");
    }
  };

  const openAnother = async () => {
    await walletApi.chooseFile();
    await refreshState();
  };

  const resolvedTheme =
    settings.theme === "system"
      ? systemIsNight
        ? "night"
        : "day"
      : settings.theme === "dark"
        ? "night"
        : "day";

  return (
    <>
      <PageHead title="Settings" />
      <section className="border-[3px] border-[#0b0b0b] bg-white shadow-[6px_6px_0_#0b0b0b]">
        <SettingRow title="Look">
          <Segment
            options={[["system", "System"], ["light", "Day"], ["dark", "Night"]]}
            value={settings.theme}
            onChange={(value) => setSetting("theme", value)}
          />
        </SettingRow>
        <SettingRow title="Network">
          <Segment options={[["xpa", "Mainnet"], ["txa", "Testnet"]]} value={settings.hrp} onChange={(value) => setSetting("hrp", value)} />
        </SettingRow>
        <SettingRow title="Explorer">
          <form className="grid gap-3" onSubmit={(event) => {
            event.preventDefault();
            setSetting("explorer", settings.explorer);
          }}>
            <Field
              name="explorer"
              label="Balances, fees and sending go through"
              value={settings.explorer}
              onChange={(value) => setSettings((old) => ({ ...old, explorer: value }))}
            />
            <button className="smallButton justify-self-start" type="submit">Save</button>
          </form>
        </SettingRow>
        <SettingRow title="Wallet file">
          <p className="break-all font-mono text-sm">{walletState?.file}</p>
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
          <p className="text-[13.5px] text-[#4b5338]">XCoin Wallet {walletState?.version}. Open source, MIT licence.</p>
        </SettingRow>
      </section>
    </>
  );
}
