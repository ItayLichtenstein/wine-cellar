import Link from "@/components/link";

/** Always within reach, never in the way: the one button of the sample cellar. */
export function DemoStart({ text }: { text: string }) {
  return (
    <div className="sticky bottom-0 z-30 -mx-4 mt-auto flex justify-center bg-gradient-to-t from-background from-60% to-transparent px-4 pt-6 pb-[calc(1rem+env(safe-area-inset-bottom))]">
      <Link href="/login" className="rounded-full bg-accent px-6 py-3 font-medium text-on-accent shadow-md">
        {text}
      </Link>
    </div>
  );
}
