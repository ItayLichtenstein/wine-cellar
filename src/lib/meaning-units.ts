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

/**
 * Splits a step into plain text and "quoted" button names, so the UI can keep
 * each quoted name on one line ("Add to Home Screen" never splits). A menu
 * sign (⋯ or ⋮) is glued to the word before it with a no-break space.
 */
export function quotedParts(text: string): { text: string; quoted: boolean }[] {
  return text
    .replace(/ ([⋯⋮])/g, " $1")
    .split(/("[^"]+")/)
    .filter(Boolean)
    .map((part) => ({ text: part, quoted: part.startsWith('"') }));
}
