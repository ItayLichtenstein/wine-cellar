"use client";

import { useT } from "@/i18n/provider";

export function Stepper({
  value,
  onChange,
  min,
  max,
  label,
}: {
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  label?: string;
}) {
  const button = "size-9 rounded-full border border-muted/40 text-lg leading-none disabled:opacity-40";
  const f = useT().fridgeSetup;
  return (
    <span className="inline-flex items-center gap-2 select-none" role="group" aria-label={label}>
      <button type="button" className={button} onClick={() => onChange(value - 1)} disabled={value <= min} aria-label={f.less}>
        −
      </button>
      <span className="w-6 text-center tabular-nums" aria-live="polite">
        {value}
      </span>
      <button type="button" className={button} onClick={() => onChange(value + 1)} disabled={value >= max} aria-label={f.more}>
        +
      </button>
    </span>
  );
}
