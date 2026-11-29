import { afterEach, describe, expect, it, vi } from "vitest";
import { THEME_KEY, applySavedTheme, applyThemeChoice, readThemeChoice } from "./theme-choice";

const root = document.documentElement;
afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  root.removeAttribute("data-theme");
});

describe("readThemeChoice", () => {
  it("reads light or dark, and anything else as the system's", () => {
    expect(readThemeChoice()).toBe("system");
    localStorage.setItem(THEME_KEY, "dark");
    expect(readThemeChoice()).toBe("dark");
    localStorage.setItem(THEME_KEY, "light");
    expect(readThemeChoice()).toBe("light");
    localStorage.setItem(THEME_KEY, "sepia");
    expect(readThemeChoice()).toBe("system");
  });

  it("falls back to the system's when storage is blocked", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(readThemeChoice()).toBe("system");
  });
});

describe("applyThemeChoice", () => {
  it("sets data-theme for light and dark and removes it for the system's", () => {
    applyThemeChoice("dark");
    expect(root.getAttribute("data-theme")).toBe("dark");
    applyThemeChoice("system");
    expect(root.hasAttribute("data-theme")).toBe(false);
  });
});

// main.tsx calls this once before the first render.
describe("applySavedTheme at startup", () => {
  it("in a browser: applies the saved choice before anything renders (the phone shell hides the switch)", () => {
    localStorage.setItem(THEME_KEY, "dark");
    applySavedTheme(false);
    expect(root.getAttribute("data-theme")).toBe("dark");
  });

  it("with no saved choice: leaves the system's scheme alone", () => {
    applySavedTheme(false);
    expect(root.hasAttribute("data-theme")).toBe(false);
  });

  it("inside Telegram: does nothing, the theme comes from Telegram's themeParams", () => {
    localStorage.setItem(THEME_KEY, "light");
    root.setAttribute("data-theme", "dark"); // as applyTheme set it from Telegram
    applySavedTheme(true);
    expect(root.getAttribute("data-theme")).toBe("dark");
  });
});
