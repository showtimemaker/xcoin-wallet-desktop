import type * as React from "react";

export function PageHead({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <h1 className="font-display text-[64px] leading-none">{title}</h1>
      {children}
    </div>
  );
}
