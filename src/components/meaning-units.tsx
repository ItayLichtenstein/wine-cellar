import { Fragment } from "react";
import { meaningUnits } from "@/lib/meaning-units";

/**
 * Short centered text that breaks only between meaning units (CLAUDE.md:
 * "ירידות שורה במקום הגיוני"). Each unit is an inline-block, so a line never
 * breaks in the middle of one.
 */
export function MeaningUnits({ text }: { text: string }) {
  return meaningUnits(text).map((part) => (
    <Fragment key={part}>
      <span className="inline-block">{part}</span>{" "}
    </Fragment>
  ));
}
