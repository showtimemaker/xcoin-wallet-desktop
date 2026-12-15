import { useId, useState } from "react";
import type * as React from "react";
import {
  validateConfirmPassphrase,
  validatePassphrase,
  validateRequired,
} from "../lib/validation";

export function XidMark({ className = "h-10 w-10" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 1024 1024" aria-hidden="true">
      <rect width="1024" height="1024" fill="#c7ff2e" />
      <path d="M763 782H631.5L511.8 595.2 391.7 782H261L422.7 535.2H322.5v-68.5h101.3L278.3 242h127.4L514 415.5 620.1 242h126.4L602.4 466.7h99.9v68.5H599.1Z" fill="#0b0b0b" />
    </svg>
  );
}

export function PageHead({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <h1 className="font-display text-[64px] leading-none">{title}</h1>
      {children}
    </div>
  );
}

export function Choice({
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

export function PassFields({ prefix = "" }: { prefix?: string }) {
  const [passphrase, setPassphrase] = useState("");
  const [confirmation, setConfirmation] = useState("");

  return (
    <>
      <Field
        name={`${prefix}pw`}
        label="Passphrase"
        type="password"
        value={passphrase}
        onChange={setPassphrase}
        minLength={8}
        autoComplete="new-password"
        validator={(value) => validatePassphrase(value)}
        hint="At least 8 characters. It encrypts the wallet file on this computer."
      />
      <Field
        name={`${prefix}pw2`}
        label="Confirm passphrase"
        type="password"
        value={confirmation}
        onChange={setConfirmation}
        minLength={8}
        autoComplete="new-password"
        validator={(value) => validateConfirmPassphrase(passphrase, value)}
      />
    </>
  );
}

export function AuthLayout({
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

export function SettingRow({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[220px_minmax(0,1fr)] gap-5 border-b-2 border-[#0b0b0b] p-[18px_20px] last:border-b-0 max-[800px]:grid-cols-1">
      <h3 className="font-display text-[22px]">{title}</h3>
      <div>{children}</div>
    </div>
  );
}

export function Segment({
  options,
  value,
  onChange,
}: {
  options: [string, string][];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="inline-flex border-[3px] border-[#0b0b0b]">
      {options.map(([key, label]) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={`border-r-2 border-[#0b0b0b] px-3 py-2 font-mono text-xs uppercase last:border-r-0 ${value === key ? "bg-[#c7ff2e] text-[#0b0b0b]" : "bg-white text-[#0b0b0b]"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function Field({
  name,
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  validator,
  hint,
  required,
  minLength,
  maxLength,
  pattern,
  inputMode,
  autoComplete,
  autoCapitalize,
  autoCorrect,
  spellCheck,
}: {
  name: string;
  label: string;
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  type?: string;
  validator?: (value: string) => string | null;
  hint?: string;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  autoComplete?: string;
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
  autoCorrect?: "on" | "off";
  spellCheck?: boolean;
}) {
  const id = useId();
  const [error, setError] = useState("");
  const [touched, setTouched] = useState(false);
  const isRequired = required ?? name !== "explorer";

  const validate = (nextValue: string) => {
    if (isRequired) {
      const requiredError = validateRequired(nextValue, label);
      if (requiredError) return requiredError;
    }
    if (!isRequired && nextValue.length === 0) return null;
    return validator?.(nextValue) ?? null;
  };

  return (
    <label className="grid gap-2">
      <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em]">{label}</span>
      <input
        id={id}
        name={name}
        type={type}
        value={value}
        onChange={(event) => {
          const nextValue = event.target.value;
          onChange?.(nextValue);
          if (touched || error) setError(validate(nextValue) ?? "");
        }}
        onBlur={(event) => {
          setTouched(true);
          setError(validate(event.target.value) ?? "");
        }}
        placeholder={placeholder}
        className="w-full border-[3px] border-[#0b0b0b] bg-[#f2f4ea] px-3 py-3 font-mono"
        required={isRequired}
        minLength={minLength}
        maxLength={maxLength}
        pattern={pattern}
        inputMode={inputMode}
        autoComplete={autoComplete}
        autoCapitalize={autoCapitalize}
        autoCorrect={autoCorrect}
        spellCheck={spellCheck}
        aria-invalid={error ? "true" : undefined}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
      />
      {hint && <span id={`${id}-hint`} className="text-xs text-[#4b5338]">{hint}</span>}
      {error && <span id={`${id}-error`} className="validationError">{error}</span>}
    </label>
  );
}
