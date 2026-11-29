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

// The page is always the darker of bg_color and secondary_bg_color, the surface the lighter, in
// both schemes, as in the browser palette (slate-950 under slate-900, slate-50 under white).
// Android, Desktop and Web already send secondary_bg_color darker in dark mode; iOS dark sends
// bg_color #000000 with a lighter secondary, so the two swap there. The scheme is not consulted.
// Confirm on real clients in the manual Telegram run.
export function themeFromTelegram(p: TelegramThemeParams, _scheme: Scheme): Record<string, string> {
  let bg = p.bg_color;
  let secondary = p.secondary_bg_color;

  if (bg && secondary) {
    const lb = luminance(bg);
    const ls = luminance(secondary);
    // The page (secondary) would be lighter than the surface (bg): swap them.
    if (lb !== null && ls !== null && ls > lb) {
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
