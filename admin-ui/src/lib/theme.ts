// Maps Telegram's themeParams onto the CSS variables that styles/tokens.css reads
// inside [data-tg]. No React here: the Telegram bootstrap calls these directly.

export type TelegramThemeParams = Partial<
  Record<
    | "bg_color"
    | "secondary_bg_color"
    | "section_bg_color"
    | "text_color"
    | "hint_color"
    | "link_color"
    | "button_color"
    | "button_text_color"
    | "accent_text_color"
    | "destructive_text_color"
    | "header_bg_color",
    string
  >
>;

type Scheme = "light" | "dark";

// Params that map one to one onto a variable (page and surface are derived below).
const DIRECT: ReadonlyArray<[keyof TelegramThemeParams, string]> = [
  ["text_color", "--tg-text"],
  ["hint_color", "--tg-hint"],
  ["button_color", "--tg-button"],
  ["button_text_color", "--tg-button-text"],
  ["accent_text_color", "--tg-accent"],
  ["destructive_text_color", "--tg-destructive"],
];

const ALL_VARS = ["--tg-bg", "--tg-surface", ...DIRECT.map(([, v]) => v)];

// WCAG relative luminance of #rgb / #rrggbb; null when the value is not a hex colour.
function luminance(color: string): number | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim());
  if (!m) return null;
  const hex = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function themeFromTelegram(p: TelegramThemeParams, scheme: Scheme): Record<string, string> {
  let bg = p.bg_color;
  let secondary = p.secondary_bg_color;

  // iOS swap guard: Telegram sometimes reports the two backgrounds the wrong way round
  // for the active scheme (dark: page must not be lighter than the surface).
  if (bg && secondary) {
    const lb = luminance(bg);
    const ls = luminance(secondary);
    if (lb !== null && ls !== null && (scheme === "dark" ? lb > ls : lb < ls)) {
      [bg, secondary] = [secondary, bg];
    }
  }

  const out: Record<string, string> = {};
  if (secondary) out["--tg-bg"] = secondary;
  const surface = p.section_bg_color ?? bg;
  if (surface) out["--tg-surface"] = surface;
  for (const [param, name] of DIRECT) {
    const value = p[param];
    if (value) out[name] = value;
  }
  return out;
}

export function applyTheme(vars: Record<string, string>, scheme: Scheme): void {
  const root = document.documentElement;
  for (const name of ALL_VARS) if (!(name in vars)) root.style.removeProperty(name);
  for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
  root.setAttribute("data-tg", "");
  root.setAttribute("data-theme", scheme);
}
