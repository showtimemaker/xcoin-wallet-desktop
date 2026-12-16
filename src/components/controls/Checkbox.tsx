import type { InputHTMLAttributes, ReactNode } from "react";

export type CheckboxProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "type"
> & {
  label: ReactNode;
};

export function Checkbox({
  label,
  className,
  ...props
}: CheckboxProps) {
  return (
    <label className="relative flex cursor-pointer items-start gap-3">
      <input
        {...props}
        type="checkbox"
        className={`peer absolute left-0 top-0 z-10 size-[22px] cursor-pointer appearance-none opacity-0 disabled:cursor-not-allowed${className ? ` ${className}` : ""}`}
      />
      <span className="grid size-[22px] shrink-0 place-content-center border-[3px] border-[var(--border)] bg-[var(--surface-bg)] shadow-[3px_3px_0_var(--shadow)] peer-checked:border-[var(--lime)] peer-checked:bg-[var(--lime)] peer-checked:[&>svg]:opacity-100 peer-focus-visible:outline-[3px] peer-focus-visible:outline-[var(--lime)] peer-focus-visible:outline-offset-[3px] peer-disabled:cursor-not-allowed peer-disabled:border-[var(--muted-ink)] peer-disabled:bg-[var(--surface-soft)] peer-disabled:shadow-none peer-disabled:opacity-70">
        <svg aria-hidden="true" viewBox="0 0 16 16" className="size-3.5 opacity-0">
          <path
            d="M3 8l3 3 7-7"
            fill="none"
            stroke="#0b0b0b"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span className="min-w-0 leading-[1.45] select-none peer-disabled:cursor-not-allowed">{label}</span>
    </label>
  );
}
