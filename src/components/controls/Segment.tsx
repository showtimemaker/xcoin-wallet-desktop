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
          className={`border-r-2 border-[#0b0b0b] px-3 py-2 font-mono text-xs uppercase last:border-r-0 ${
            value === key
              ? "bg-[#c7ff2e] text-[#0b0b0b]"
              : "bg-white text-[#0b0b0b]"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
