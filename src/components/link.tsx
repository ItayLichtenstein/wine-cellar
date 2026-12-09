import NextLink from "next/link";
import type { ComponentProps } from "react";

/**
 * Every link in the app. Next.js prefetches each link that comes into view,
 * and each prefetch runs the page on the server: one app open ran ~15 pages
 * (the bottom bar and "עוד"), most of the free plan's CPU (9.12). Here a page
 * runs only when it is opened. A link may still pass prefetch to opt back in.
 */
export default function Link(props: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={false} {...props} />;
}
