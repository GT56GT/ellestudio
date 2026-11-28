import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";

type Theme = "system" | "light" | "dark";

function read(): Theme {
  try {
    const v = localStorage.getItem("ellie-theme");
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}

// ThemeSwitch cycles the colour scheme: the system's, light, dark. The choice is remembered
// in this browser only.
export function ThemeSwitch({ compact = false }: { compact?: boolean }) {
  const [theme, setTheme] = useState<Theme>(read);
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "system") root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", theme);
    try {
      localStorage.setItem("ellie-theme", theme);
    } catch {
      /* private mode: the choice lasts for this visit */
    }
  }, [theme]);
  const next: Theme = theme === "system" ? "light" : theme === "light" ? "dark" : "system";
  const label = { system: "Theme: match system", light: "Theme: light", dark: "Theme: dark" }[theme];
  const Icon = { system: Monitor, light: Sun, dark: Moon }[theme];
  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      aria-label={label}
      className="flex h-11 w-full items-center gap-3 rounded-sm px-3 text-base text-muted outline-none transition-colors duration-120 hover:bg-page hover:text-fg focus-visible:ring-2 focus-visible:ring-brand"
    >
      <Icon className="size-6 shrink-0 p-0.5" aria-hidden />
      {!compact && <span className="truncate">{label}</span>}
    </button>
  );
}
