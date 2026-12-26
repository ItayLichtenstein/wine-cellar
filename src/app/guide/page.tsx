import { pageTitle } from "@/i18n/metadata";
import { getT } from "@/i18n/server";
import { BackLink } from "@/components/back-link";
import { GuideTour } from "./tour";

export const generateMetadata = pageTitle((t) => t.titles.guide);

/**
 * The beginner's guide: a short, touchable tour (see tour.tsx). The home page
 * sends a new user here with ?first=1, which opens on the ways to start.
 */
export default async function GuidePage({ searchParams }: { searchParams: Promise<{ first?: string; fridge?: string }> }) {
  const params = await searchParams;
  const first = params.first === "1";
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-4 px-4 py-6">
      {!first && <BackLink href="/" label={(await getT()).nav.fridge} />}
      <GuideTour first={first} noFridge={first || params.fridge === "no"} />
    </main>
  );
}
