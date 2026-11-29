import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// text-hero is a font size in this design's type scale. Without telling tailwind-merge, it
// takes text-hero for a text colour and drops it whenever a colour such as text-fg follows.
const twMerge = extendTailwindMerge({ extend: { classGroups: { "font-size": [{ text: ["hero"] }] } } });

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
