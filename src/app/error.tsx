"use client"; // Error boundaries must be Client Components

import { ErrorScreen } from "@/components/error-screen";

/** A page that failed: the screen shows inside the layout, with the bottom bar. */
export default function Error(props: { error: unknown; retry: () => void }) {
  return <ErrorScreen {...props} />;
}
