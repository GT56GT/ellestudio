// The browser's manual theme override (spec 5.2): the system's scheme, light or dark, remembered
// in this browser only. Telegram never uses it: there the theme comes from themeParams.
export type ThemeChoice = "system" | "light" | "dark";

export const THEME_KEY = "ellie-theme";

export function readThemeChoice(): ThemeChoice {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}

export function applyThemeChoice(theme: ThemeChoice): void {
  const root = document.documentElement;
  if (theme === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", theme);
}

export function saveThemeChoice(theme: ThemeChoice): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* private mode: the choice lasts for this visit */
  }
}

// Called once at startup, before the first render: the switch itself may not be mounted (on a
// phone it lives in the More sheet), and the sign-in screen has none.
export function applySavedTheme(inTelegram: boolean): void {
  if (!inTelegram) applyThemeChoice(readThemeChoice());
}
