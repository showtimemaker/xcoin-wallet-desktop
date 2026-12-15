import type { SelectHTMLAttributes } from "react";

export type SelectOption = {
  value: string | number;
  label: string;
};

export type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, "children"> & {
  options: readonly SelectOption[];
};

export function Select({
  options,
  className,
  ...props
}: SelectProps) {
  return (
    <div className="relative w-fit max-w-full">
      <select
        className={`min-h-[46px] min-w-[180px] max-w-full w-fit appearance-none border-[3px] border-[var(--border)] bg-[var(--surface-muted)] py-[9px] pr-[46px] pl-[14px] font-mono text-[13px] font-semibold text-[var(--ink)] shadow-[3px_3px_0_var(--shadow)] [field-sizing:content] focus:outline-none disabled:cursor-not-allowed disabled:border-[var(--muted-ink)] disabled:bg-[var(--surface-soft)] disabled:text-[var(--muted-ink)] disabled:opacity-70 disabled:shadow-none${className ? ` ${className}` : ""}`}
        {...props}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        className="pointer-events-none absolute top-1/2 right-4 size-3 -translate-y-1/2"
      >
        <path
          d="m3 6 5 5 5-5"
          fill="none"
          stroke="var(--ink)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}
