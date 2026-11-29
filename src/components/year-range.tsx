type Words = { fromYear: (y: number) => string; untilYear: (y: number) => string };

/**
 * A range of years such as a drinking window: "2021–2027", or with only one
 * end known "until 2027" / "from 2021" (never "?–2027": an unknown year is
 * not shown as data). Both ends: dir="ltr", or in Hebrew the browser shows
 * it as "2027–2021"; one end reads in the page's own direction.
 * Takes the words, not useT, so it works in server and client components.
 */
export function YearRange({ from, to, words, parens = false, className = "" }: { from: number | null; to: number | null; words: Words; parens?: boolean; className?: string }) {
  if (!from && !to) return null;
  const [open, close] = parens ? ["(", ")"] : ["", ""];
  if (from && to)
    return (
      <span dir="ltr" className={`whitespace-nowrap ${className}`}>
        {open}
        {from}–{to}
        {close}
      </span>
    );
  return (
    <span className={`whitespace-nowrap ${className}`}>
      {open}
      {from ? words.fromYear(from) : words.untilYear(to!)}
      {close}
    </span>
  );
}

/** The same as plain text, for places that build a string (e.g. a table cell). */
export function yearRangeText(from: number | null, to: number | null, words: Words): string {
  return from && to ? `${from}–${to}` : from ? words.fromYear(from) : to ? words.untilYear(to) : "";
}
