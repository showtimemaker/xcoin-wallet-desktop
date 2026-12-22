import { useEffect, useState } from "react";
import type * as React from "react";
import { DangerButton, SmallButton } from "../components/controls/Button";
import { Checkbox } from "../components/controls/Checkbox";
import { Field } from "../components/controls/Input";
import { Segment } from "../components/controls/Segment";
import { Select } from "../components/controls/Select";
import { PageHead } from "../components/PageHead";
import { SettingRow } from "../components/layout/SettingRow";
import { validateExplorerUrl, validateUnlockPassphrase } from "../lib/validation";
import {
  getUpdateCheckMessage,
  setContentProtected,
  updateApi,
  walletApi,
} from "../lib/tauri";
import type { UpdateInfo } from "../lib/tauri";
import { useWalletStore } from "../store/walletStore";
import type { WalletSettings } from "../types/wallet";

export function Settings() {
  const walletState = useWalletStore((state) => state.walletState);
  const refreshState = useWalletStore((state) => state.refreshState);
  const setScreen = useWalletStore((state) => state.setScreen);
  const notify = useWalletStore((state) => state.notify);
  const view = useWalletStore((state) => state.view);
  const [settings, setSettings] = useState<WalletSettings>(
    walletState?.settings ?? {
      theme: "system",
      explorer: "",
      hrp: "xpa",
      file: "",
      auto_lock_minutes: 0,
      lock_on_background: true,
      auto_update: true,
    },
  );
  const [seedPass, setSeedPass] = useState("");
  const [seed, setSeed] = useState("");
  const [update, setUpdate] = useState<UpdateInfo | null>(null);
  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateDownloading, setUpdateDownloading] = useState(false);

  // The shell keeps Settings mounted but hidden; clear the seed once the
  // user navigates away so it is not shown again on return.
  useEffect(() => {
    if (view !== "settings") {
      setSeed("");
      setSeedPass("");
    }
  }, [view]);

  // Block screen capture while the seed is on screen, and always release
  // the protection when leaving or unmounting.
  useEffect(() => {
    const active = seed !== "" && view === "settings";
    setContentProtected(active).catch((error) => {
      notify(error instanceof Error ? error.message : String(error), "error");
    });
  }, [seed, view, notify]);

  useEffect(
    () => () => {
      void setContentProtected(false).catch(() => undefined);
    },
    [],
  );

  useEffect(() => {
    if (walletState) {
      setSettings({
        ...walletState.settings,
        auto_lock_minutes: walletState.settings.auto_lock_minutes ?? 0,
        lock_on_background: walletState.settings.lock_on_background ?? true,
        auto_update: walletState.settings.auto_update ?? true,
      });
    }
  }, [walletState]);

  const setSetting = async (
    key:
      | "theme"
      | "hrp"
      | "explorer"
      | "auto_lock_minutes"
      | "lock_on_background"
      | "auto_update",
    value: string,
  ) => {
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
    const passphraseError = validateUnlockPassphrase(seedPass);
    if (passphraseError) return notify(passphraseError, "error");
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
      if (!result) return;
      notify(`Backed up to ${result.backup}`, "ok");
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), "error");
    }
  };

  const openAnother = async () => {
    try {
      const selected = await walletApi.chooseFile();
      if (!selected) return;
      const next = await refreshState();
      setScreen(next.unlocked ? "shell" : "unlock");
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), "error");
    }
  };

  const checkForUpdate = async () => {
    setUpdateChecking(true);
    try {
      const available = await updateApi.check();
      setUpdate(available);
      const message = getUpdateCheckMessage(available);
      if (message) notify(message, "ok");
    } catch (error) {
      setUpdate(null);
      notify(error instanceof Error ? error.message : String(error), "error");
    } finally {
      setUpdateChecking(false);
    }
  };

  const installUpdate = async () => {
    setUpdateDownloading(true);
    try {
      await updateApi.downloadAndInstall();
      await updateApi.relaunch();
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error), "error");
    } finally {
      setUpdateDownloading(false);
    }
  };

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
        <SettingRow title="Auto-lock">
          <div className="grid gap-4">
            <label className="grid gap-2">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em]">
                Lock after inactivity
              </span>
              <Select
                name="auto-lock-minutes"
                value={settings.auto_lock_minutes}
                onChange={(event) => setSetting("auto_lock_minutes", event.target.value)}
                disabled={settings.lock_on_background}
                aria-describedby={settings.lock_on_background ? "background-lock-active" : undefined}
                options={[
                  { value: 0, label: "No auto-lock" },
                  ...[1, 2, 3, 4, 5, 10, 15, 20, 30, 60, 120].map((minutes) => ({
                    value: minutes,
                    label:
                      minutes === 60
                        ? "60 minutes (1 hour)"
                        : minutes === 120
                          ? "120 minutes (2 hours)"
                          : `${minutes} minutes`,
                  })),
                ]}
              />
            </label>
            <Checkbox
              name="lock-on-background"
              checked={settings.lock_on_background}
              onChange={(event) =>
                setSetting("lock_on_background", event.target.checked ? "true" : "false")
              }
              label={
                <span id="background-lock-active">
                  Lock when the app is not in the foreground
                </span>
              }
            />
          </div>
        </SettingRow>
        <SettingRow title="Explorer">
          <form className="grid gap-3" onSubmit={(event) => {
            event.preventDefault();
            const explorerError = validateExplorerUrl(settings.explorer);
            if (explorerError) return notify(explorerError, "error");
            setSetting("explorer", settings.explorer);
          }}>
            <Field
              name="explorer"
              label="Balances, fees and sending go through"
              value={settings.explorer}
              onChange={(value) => setSettings((old) => ({ ...old, explorer: value }))}
              required={false}
              maxLength={2048}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              inputMode="url"
              validator={validateExplorerUrl}
            />
            <SmallButton className="justify-self-start" type="submit">Save</SmallButton>
          </form>
        </SettingRow>
        <SettingRow title="Wallet file">
          <p className="select-text break-all font-mono text-sm">{walletState?.file}</p>
          <div className="mt-3 flex gap-3">
            <SmallButton onClick={backup}>Back up the file</SmallButton>
            <SmallButton onClick={openAnother}>Open another</SmallButton>
          </div>
        </SettingRow>
        <SettingRow title="Seed">
          <form className="grid gap-3" onSubmit={revealSeed}>
            <Field
              name="seed-pass"
              label="Passphrase, to show the seed"
              type="password"
              value={seedPass}
              onChange={setSeedPass}
              autoComplete="current-password"
              validator={validateUnlockPassphrase}
            />
            <DangerButton className="justify-self-start" type="submit" disabled={!seedPass}>Show seed</DangerButton>
          </form>
          {seed && view === "settings" && (
            <p className="select-text mt-4 break-all border-[3px] border-[#0b0b0b] p-3 font-mono">{seed}</p>
          )}
        </SettingRow>
        <SettingRow title="Updates">
          <div className="grid gap-3">
            <Checkbox
              name="auto-update"
              checked={settings.auto_update}
              onChange={(event) =>
                setSetting("auto_update", event.target.checked ? "true" : "false")
              }
              label={<span>Automatically download and install updates</span>}
            />
            <div className="flex gap-3">
              <SmallButton onClick={checkForUpdate} disabled={updateChecking || updateDownloading}>
                {updateChecking ? "Checking..." : "Check for updates"}
              </SmallButton>
              {update && (
                <SmallButton onClick={installUpdate} disabled={updateDownloading}>
                  {updateDownloading ? "Updating..." : `Update to ${update.version}`}
                </SmallButton>
              )}
            </div>
          </div>
        </SettingRow>
        <SettingRow title="About">
          <p className="text-[13.5px] text-[#4b5338]">XCoin Wallet {walletState?.version}. Open source, MIT licence.</p>
        </SettingRow>
      </section>
    </>
  );
}
