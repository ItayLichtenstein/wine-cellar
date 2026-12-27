import type { Locale } from "@/i18n/locales";

/** What the database calls someone who signed up without a name (handle_new_user). */
export const NO_NAME = "משתמש חדש";

/** A person's name for display; the placeholder follows the reader's language. */
export const personName = (name: string, locale: Locale): string => (locale === "en" && name === NO_NAME ? "New user" : name);
