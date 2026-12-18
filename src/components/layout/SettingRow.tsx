import type * as React from "react";

export function SettingRow({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-[220px_minmax(0,1fr)] items-center gap-5 border-b-2 border-[#0b0b0b] p-[18px_20px] last:border-b-0 max-[800px]:grid-cols-1">
      <h3 className="font-display text-[22px]">{title}</h3>
      <div>{children}</div>
    </div>
  );
}
