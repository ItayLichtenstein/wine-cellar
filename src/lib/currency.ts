/**
 * The currency a cellar's prices are written in (ADR 0021). Most cellars have
 * none stored, and that means shekels. Nothing is ever converted.
 */
export const CURRENCIES = { USD: "$", EUR: "€", GBP: "£", ILS: "₪" } as const;
export type Currency = keyof typeof CURRENCIES;
export type CurrencySymbol = (typeof CURRENCIES)[Currency];
export const SHEKEL: CurrencySymbol = "₪";

/** The sign for what the database keeps; empty or unknown = shekels. */
export function currencySymbol(stored: unknown): CurrencySymbol {
  return typeof stored === "string" && Object.hasOwn(CURRENCIES, stored) ? CURRENCIES[stored as Currency] : SHEKEL;
}

/** The code behind a sign. */
export function currencyOf(symbol: CurrencySymbol): Currency {
  return (Object.keys(CURRENCIES) as Currency[]).find((c) => CURRENCIES[c] === symbol) ?? "ILS";
}

/** Texts are written with ₪ ("We paid (₪)"): the same text in the cellar's currency. */
export function inCurrency(text: string, symbol: CurrencySymbol): string {
  return symbol === SHEKEL ? text : text.replaceAll(SHEKEL, symbol);
}

/** "₪1,250", with at most `decimals` digits after the point. */
export function money(n: number, symbol: CurrencySymbol = SHEKEL, decimals = 0): string {
  return `${symbol}${n.toLocaleString("he-IL", { maximumFractionDigits: decimals })}`;
}
