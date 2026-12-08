/**
 * The × that closes a sheet: one look in every sheet, at the top corner,
 * with a 44px tap area (Apple's minimum) and a spoken label. Design report
 * tasks 18–19: before this the × came in four sizes and two glyphs.
 */
export function CloseButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="-me-2 flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface hover:text-foreground"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
        <path d="M6 6l12 12M18 6 6 18" />
      </svg>
    </button>
  );
}
