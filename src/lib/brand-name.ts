import type { Locale } from "@/i18n/locales";

/** The catalog keeps the Israeli market's brands in Hebrew; these are their own names, as printed on the fridge. */
export const BRAND_NAMES: Record<string, string> = { "לנדרס": "Landers", "וינופו": "Vinopo", "האייר": "Haier", "קאסו": "Caso", "ויין בר": "WineBar", "יורוקייב": "EuroCave" };

/** A fridge's brand as the reader knows it. For display only: what is saved does not change. */
export const brandName = (brand: string, locale: Locale): string => (locale === "en" ? (BRAND_NAMES[brand] ?? brand) : brand);
