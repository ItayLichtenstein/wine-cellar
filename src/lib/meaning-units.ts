/**
 * Splits a short explanation into meaning units, after each comma, period,
 * question mark or exclamation mark, and before an opening parenthesis
 * (the punctuation stays with the unit before it). The UI wraps each unit in
 * an inline-block, so a line breaks between units and not in the middle of
 * one ("19 for 2019" stays together).
 */
export function meaningUnits(text: string): string[] {
  return text.split(/(?<=[,.?!]) +| +(?=\()/).filter(Boolean);
}
