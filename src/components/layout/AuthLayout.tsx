import type * as React from "react";
import { TextButton } from "../controls/Button";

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
        <span className="self-start bg-[#c7ff2e] px-2 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0b0b0b]">
          {eyebrow}
        </span>
        <h1 className="font-display text-[150px] leading-[0.82] max-[1000px]:text-[96px]">
          {title}
        </h1>
        <span />
      </section>
      <section className="flex flex-col gap-[18px] overflow-y-auto p-10">
        <TextButton className="self-start" onClick={onBack}>
          ← Back
        </TextButton>
        {children}
      </section>
    </main>
  );
}
