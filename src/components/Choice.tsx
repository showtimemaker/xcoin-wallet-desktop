export function Choice({
  title,
  detail,
  lime = false,
  onClick,
  disabled = false,
}: {
  title: string;
  detail: string;
  lime?: boolean;
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`select-none grid gap-1 border-[3px] p-[18px] text-left ${
        lime
          ? "border-[var(--border)] bg-[var(--lime)] text-[var(--lime-ink)]"
          : "border-[var(--border)] bg-[var(--surface-bg)] text-[var(--ink)]"
      } shadow-[6px_6px_0_var(--shadow)] disabled:cursor-not-allowed disabled:border-[#a8ad9a] disabled:bg-[var(--surface-soft)] disabled:opacity-60 disabled:shadow-none`}
    >
      <b className="font-display text-[26px]">{title}</b>
      <span className="text-sm text-[var(--muted-ink)]">{detail}</span>
    </button>
  );
}
