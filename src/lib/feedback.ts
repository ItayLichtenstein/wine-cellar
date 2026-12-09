/**
 * A problem report from a user (ADR 0019, update 1). Pure: turns what the
 * user wrote and where they are into the row the database saves. The page
 * is the path only: a query string can hold a search or a token.
 */

export const FEEDBACK_MAX = 2000;

export type Feedback = { message: string; page: string; device: string };

export function toFeedback(text: string, href: string, userAgent: string): Feedback | null {
  const message = text.trim().slice(0, FEEDBACK_MAX);
  if (!message) return null;
  let page = "?";
  try {
    page = new URL(href).pathname.slice(0, 200);
  } catch {}
  return { message, page, device: userAgent.slice(0, 200) };
}
