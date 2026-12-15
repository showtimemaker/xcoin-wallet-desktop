import { useId, useState } from "react";
import type {
  HTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
} from "react";
import { validateRequired } from "../../lib/validation";

export type InputProps = InputHTMLAttributes<HTMLInputElement>;

export function Input({
  className,
  ...props
}: InputProps) {
  return (
    <input
      className={`w-full border-[3px] border-[var(--border)] bg-[var(--surface-bg)] px-3 py-3 font-mono text-[var(--ink)] caret-[var(--ink)] shadow-[3px_3px_0_var(--shadow)] focus:outline-none aria-invalid:border-[#d6262f] disabled:shadow-none${className ? ` ${className}` : ""}`}
      {...props}
    />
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
  hint?: ReactNode;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  inputMode?: HTMLAttributes<HTMLInputElement>["inputMode"];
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
      <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em]">
        {label}
      </span>
      <Input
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
      {hint && (
        <span id={`${id}-hint`} className="text-xs text-[var(--muted-ink)]">
          {hint}
        </span>
      )}
      {error && (
        <span id={`${id}-error`} className="font-mono text-[12px] font-semibold text-[#d6262f]">
          {error}
        </span>
      )}
    </label>
  );
}
