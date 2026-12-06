import type { Database } from "./database.types";

/**
 * A bottle's size (migration 62). Per bottle: one wine can have regular
 * bottles and a magnum. Empty = not said, and the card shows nothing.
 */
export type BottleSize = Database["public"]["Enums"]["bottle_size"];

export const BOTTLE_SIZES: BottleSize[] = ["half", "standard", "magnum", "double_magnum"];

export const isBottleSize = (v: unknown): v is BottleSize => typeof v === "string" && (BOTTLE_SIZES as string[]).includes(v);
