import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { applyThemeChoice, readThemeChoice, saveThemeChoice, type ThemeChoice as Theme } from "@/lib/theme-choice";

// ThemeSwitch cycles the colour scheme: the system's, light, dark. The choice is remembered
// in this browser only; main.tsx applies it at startup, so this is only the control.
export function ThemeSwitch({ compact = false }: { compact?: boolean }) {
  const [theme, setTheme] = useState<Theme>(readThemeChoice);
  useEffect(() => {
    applyThemeChoice(theme);
    saveThemeChoice(theme);
  }, [theme]);
  const next: Theme = theme === "system" ? "light" : theme === "light" ? "dark" : "system";
  const label = { system: "Theme: match system", light: "Theme: light", dark: "Theme: dark" }[theme];
  const Icon = { system: Monitor, light: Sun, dark: Moon }[theme];
  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      aria-label={label}
      className="flex h-11 w-full items-center gap-3 rounded-sm px-3 text-base text-muted outline-hidden transition-colors duration-120 hover:bg-page hover:text-fg focus-visible:ring-2 focus-visible:ring-brand"
    >
      <Icon className="size-6 shrink-0 p-0.5" aria-hidden />
      {!compact && <span className="truncate">{label}</span>}
    </button>
  );
}
