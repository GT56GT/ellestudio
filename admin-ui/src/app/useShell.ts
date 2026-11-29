import { useSyncExternalStore } from "react";
import { isTelegram } from "@/lib/telegram";

export type Shell = "desktop" | "tablet" | "mobile";

function subscribe(on: () => void) {
  window.addEventListener("resize", on);
  return () => window.removeEventListener("resize", on);
}

function shellFor(width: number): Shell {
  return width >= 1024 ? "desktop" : width >= 768 ? "tablet" : "mobile";
}

// useShell picks the app chrome (spec 6.1). Inside Telegram it is always the phone shell,
// whatever the window width, so Telegram Desktop gets it too.
export function useShell(): Shell {
  const byWidth = useSyncExternalStore(subscribe, () => shellFor(window.innerWidth));
  return isTelegram() ? "mobile" : byWidth;
}
