import type { TextareaHTMLAttributes } from "react";

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement>;

export function Textarea({
  className,
  ...props
}: TextareaProps) {
  return (
    <textarea
      className={`min-h-24 resize-none border-[3px] border-[var(--border)] bg-[var(--surface-bg)] p-3 font-mono text-[var(--ink)] caret-[var(--ink)] focus:outline-none aria-invalid:border-[#d6262f]${className ? ` ${className}` : ""}`}
      {...props}
    />
  );
}
