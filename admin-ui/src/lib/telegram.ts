// Bridge to the Telegram Mini App runtime. No JSX here. Everything is a no-op
// outside Telegram, so screens can call these hooks unconditionally.
import { useEffect, useRef } from "react";
import { applyTheme, themeFromTelegram, type TelegramThemeParams } from "./theme";

type Handler = () => void;

interface TelegramButton {
  show(): void;
  hide(): void;
  onClick(fn: Handler): void;
  offClick(fn: Handler): void;
}

interface TelegramMainButton extends TelegramButton {
  setText(text: string): void;
  enable(): void;
  disable(): void;
}

export interface TelegramWebApp {
  ready(): void;
  expand(): void;
  /** Bot API 7.7+. */
  disableVerticalSwipes?(): void;
  isVersionAtLeast?(version: string): boolean;
  initData?: string;
  colorScheme: "light" | "dark";
  themeParams: TelegramThemeParams;
  onEvent(event: string, fn: Handler): void;
  BackButton: TelegramButton;
  MainButton: TelegramMainButton;
  HapticFeedback: {
    notificationOccurred(kind: "success" | "error" | "warning"): void;
    impactOccurred(kind: "light" | "medium" | "heavy" | "rigid" | "soft"): void;
  };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

const SCRIPT_URL = "https://telegram.org/js/telegram-web-app.js";

// launchData returns the Mini App's signed launch data when the panel was
// opened from Ellie's /admin button (Telegram puts it in the URL hash).
export function launchData(): string | null {
  const hash = window.location.hash.slice(1);
  if (!hash.includes("tgWebAppData=")) return null;
  return new URLSearchParams(hash).get("tgWebAppData");
}

// Sticky: the launch hash is cleared after sign-in, but the page stays inside
// Telegram for its whole life. Seeded at module load, re-checked until true.
let inside = false;

export function isTelegram(): boolean {
  if (!inside) inside = launchData() !== null || !!window.Telegram?.WebApp?.initData;
  return inside;
}
isTelegram();

function webApp(): TelegramWebApp | null {
  return window.Telegram?.WebApp ?? null;
}

function syncTheme(app: TelegramWebApp): void {
  applyTheme(themeFromTelegram(app.themeParams, app.colorScheme), app.colorScheme);
}

let loading: Promise<TelegramWebApp | null> | null = null;

// loadTelegram injects Telegram's script once, only inside Telegram, then
// readies the app, expands it, stops Telegram's swipe-to-close and keeps the theme in step with Telegram's.
export function loadTelegram(): Promise<TelegramWebApp | null> {
  if (loading) return loading;
  if (!isTelegram()) return Promise.resolve(null);
  loading = new Promise<TelegramWebApp | null>((resolve) => {
    const start = () => {
      const app = webApp();
      if (!app) return resolve(null);
      app.ready();
      app.expand();
      // Telegram's own vertical swipe would collapse the Mini App before a pull-to-refresh can
      // register. Only Bot API 7.7+ has the method.
      if (typeof app.disableVerticalSwipes === "function" && (app.isVersionAtLeast?.("7.7") ?? true)) app.disableVerticalSwipes();
      syncTheme(app);
      app.onEvent("themeChanged", () => syncTheme(app));
      resolve(app);
    };
    if (webApp()) return start();
    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = start;
    script.onerror = () => resolve(null);
    document.head.appendChild(script);
  });
  return loading;
}

// useBackButton shows Telegram's BackButton while onBack is set.
export function useBackButton(onBack: (() => void) | null): void {
  const active = onBack !== null;
  const latest = useRef(onBack);
  latest.current = onBack;
  useEffect(() => {
    const app = webApp();
    if (!app) return;
    if (!active) {
      app.BackButton.hide();
      return;
    }
    const click = () => latest.current?.();
    app.BackButton.onClick(click);
    app.BackButton.show();
    return () => {
      app.BackButton.offClick(click);
      app.BackButton.hide();
    };
  }, [active]);
}

// useMainButton drives Telegram's MainButton as the page's primary action.
export function useMainButton(cfg: { text: string; onClick: () => void; enabled?: boolean } | null): void {
  const active = cfg !== null;
  const text = cfg?.text;
  const enabled = cfg?.enabled ?? true;
  const latest = useRef(cfg?.onClick);
  latest.current = cfg?.onClick;
  useEffect(() => {
    const app = webApp();
    if (!app || text === undefined) return;
    app.MainButton.setText(text);
    if (enabled) app.MainButton.enable();
    else app.MainButton.disable();
  }, [text, enabled]);
  useEffect(() => {
    const app = webApp();
    if (!app) return;
    if (!active) {
      app.MainButton.hide();
      return;
    }
    const click = () => latest.current?.();
    app.MainButton.onClick(click);
    app.MainButton.show();
    return () => {
      app.MainButton.offClick(click);
      app.MainButton.hide();
    };
  }, [active]);
}

export function haptic(kind: "success" | "error" | "light"): void {
  const app = webApp();
  if (!app) return;
  if (kind === "light") app.HapticFeedback.impactOccurred("light");
  else app.HapticFeedback.notificationOccurred(kind);
}
