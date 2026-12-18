import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  children: ReactNode;
};

function mergeClassName(base: string, className?: string) {
  return className ? `${base} ${className}` : base;
}

export function PrimaryButton({
  className,
  type = "button",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={mergeClassName(
        "select-none inline-flex cursor-pointer items-center justify-center border-[3px] border-[var(--border)] bg-[var(--lime)] px-[16px] py-[13px] font-mono text-[13px] font-bold uppercase tracking-[0.08em] text-[var(--lime-ink)] shadow-[4px_4px_0_var(--shadow)] disabled:cursor-not-allowed disabled:border-[var(--muted-ink)] disabled:bg-[var(--surface-soft)] disabled:text-[var(--muted-ink)] disabled:shadow-none",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function SmallButton({
  className,
  type = "button",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={mergeClassName(
        "select-none inline-flex cursor-pointer items-center justify-center border-[3px] border-[var(--border)] bg-[var(--surface-bg)] px-[10px] py-[8px] font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--ink)] shadow-[3px_3px_0_var(--shadow)] disabled:cursor-not-allowed disabled:border-[var(--muted-ink)] disabled:bg-[var(--surface-soft)] disabled:text-[var(--muted-ink)] disabled:shadow-none",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function DangerButton({
  className,
  type = "button",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={mergeClassName(
        "select-none inline-flex cursor-pointer items-center justify-center border-[3px] border-[var(--border)] bg-[#d6262f] px-[16px] py-[13px] font-mono text-[13px] font-bold uppercase tracking-[0.08em] text-white shadow-[4px_4px_0_var(--shadow)] disabled:cursor-not-allowed disabled:border-[var(--muted-ink)] disabled:bg-[var(--surface-soft)] disabled:text-[var(--muted-ink)] disabled:shadow-none",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function TextButton({
  className,
  type = "button",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={mergeClassName(
        "select-none cursor-pointer font-mono text-xs uppercase underline underline-offset-4",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function NavButton({
  active = false,
  className,
  type = "button",
  children,
  ...props
}: ButtonProps & { active?: boolean }) {
  return (
    <button
      type={type}
      aria-current={active ? "page" : undefined}
      className={mergeClassName(
        `select-none border-l-[6px] px-[18px] py-[14px] text-left font-mono text-[13px] font-semibold uppercase tracking-[0.12em] ${
          active
            ? "border-[#0b0b0b] bg-[#c7ff2e] text-[#0b0b0b]"
            : "border-transparent text-[#0b0b0b] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
        }`,
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
