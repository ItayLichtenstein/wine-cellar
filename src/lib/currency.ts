/**
 * The currency a cellar's prices are written in (ADR 0021). Most cellars have
 * none stored, and that means shekels. Nothing is ever converted.
 */
export const CURRENCIES = {
  USD: "$", EUR: "€", GBP: "£",
  // The rest, by name in English. Every sign is different, so a price says which currency it is.
  ARS: "AR$", AUD: "A$", BRL: "R$", CAD: "C$", CLP: "CL$", CNY: "CN¥", CZK: "Kč", DKK: "DKK",
  GEL: "₾", HKD: "HK$", HUF: "Ft", INR: "₹", ILS: "₪", JPY: "¥", MXN: "MX$", NZD: "NZ$", NOK: "NOK",
  PLN: "zł", RON: "lei", SGD: "S$", ZAR: "ZAR", KRW: "₩", SEK: "SEK", CHF: "CHF", TWD: "NT$",
  THB: "฿", TRY: "₺", AED: "AED",
} as const;
/** Offered at once; the others are behind "Other". */
export const MAIN_CURRENCIES = ["USD", "EUR", "GBP"] as const satisfies Currency[];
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

/** An amount with its sign; a sign that ends in a letter keeps a space ("CHF 120", but "$120"). */
export function withSign(amount: number | string, symbol: CurrencySymbol): string {
  return /\p{L}$/u.test(symbol) ? `${symbol} ${amount}` : `${symbol}${amount}`;
}

/** Texts are written with ₪ ("We paid (₪)", "₪120 each"): the same text in the cellar's currency. */
export function inCurrency(text: string, symbol: CurrencySymbol): string {
  if (symbol === SHEKEL) return text;
  return text.replace(/₪(\d*)/g, (_, amount: string) => (amount ? withSign(amount, symbol) : symbol));
}

/** "₪1,250", with at most `decimals` digits after the point. */
export function money(n: number, symbol: CurrencySymbol = SHEKEL, decimals = 0): string {
  return withSign(n.toLocaleString("he-IL", { maximumFractionDigits: decimals }), symbol);
}
