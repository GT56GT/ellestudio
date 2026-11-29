import { afterEach, describe, expect, it } from "vitest";
import { applyTheme, themeFromTelegram } from "./theme";

describe("themeFromTelegram", () => {
  it("maps every param to its role variable (page <- secondary, surface <- section ?? bg)", () => {
    const vars = themeFromTelegram(
      {
        bg_color: "#222222",
        secondary_bg_color: "#111111",
        section_bg_color: "#333333",
        text_color: "#eeeeee",
        hint_color: "#aaaaaa",
        link_color: "#0088cc",
        button_color: "#ff8800",
        button_text_color: "#000000",
        accent_text_color: "#ffcc00",
        destructive_text_color: "#ff0000",
        header_bg_color: "#444444",
      },
      "dark",
    );
    expect(vars).toEqual({
      "--tg-bg": "#111111",
      "--tg-surface": "#333333",
      "--tg-text": "#eeeeee",
      "--tg-hint": "#aaaaaa",
      "--tg-button": "#ff8800",
      "--tg-button-text": "#000000",
      "--tg-accent": "#ffcc00",
      "--tg-destructive": "#ff0000",
    });
  });

  it("falls back to bg_color for the surface when there is no section colour", () => {
    expect(themeFromTelegram({ bg_color: "#202020", secondary_bg_color: "#101010" }, "dark")).toEqual({
      "--tg-bg": "#101010",
      "--tg-surface": "#202020",
    });
  });

  // Realistic param sets. The rule: the page is the darker of bg_color and secondary_bg_color in
  // both schemes, as in the browser palette (slate-950 under slate-900, slate-50 under white).
  // The values per platform are approximate; the manual Telegram run confirms them.
  describe("page is the darker background, surface the lighter", () => {
    it("Telegram Android dark: secondary is already darker, so nothing swaps", () => {
      const p = { bg_color: "#212d3b", secondary_bg_color: "#151e27", section_bg_color: "#1d2733" };
      expect(themeFromTelegram(p, "dark")).toEqual({ "--tg-bg": "#151e27", "--tg-surface": "#1d2733" });
      const { section_bg_color: _drop, ...noSection } = p;
      expect(themeFromTelegram(noSection, "dark")).toEqual({ "--tg-bg": "#151e27", "--tg-surface": "#212d3b" });
    });

    it("iOS dark: bg is black and secondary lighter, so they swap and black is the page", () => {
      expect(themeFromTelegram({ bg_color: "#000000", secondary_bg_color: "#1c1c1d" }, "dark")).toEqual({
        "--tg-bg": "#000000",
        "--tg-surface": "#1c1c1d",
      });
      expect(
        themeFromTelegram({ bg_color: "#000000", secondary_bg_color: "#1c1c1d", section_bg_color: "#2c2c2e" }, "dark"),
      ).toEqual({ "--tg-bg": "#000000", "--tg-surface": "#2c2c2e" });
    });

    it("Desktop dark: the darker of the two is the page", () => {
      expect(themeFromTelegram({ bg_color: "#17212b", secondary_bg_color: "#0e1621" }, "dark")).toEqual({
        "--tg-bg": "#0e1621",
        "--tg-surface": "#17212b",
      });
    });

    it("light: grey page under white surface, and swapped back when reported the other way", () => {
      expect(
        themeFromTelegram({ bg_color: "#ffffff", secondary_bg_color: "#efeff4", section_bg_color: "#ffffff" }, "light"),
      ).toEqual({ "--tg-bg": "#efeff4", "--tg-surface": "#ffffff" });
      expect(themeFromTelegram({ bg_color: "#f0f0f0", secondary_bg_color: "#ffffff" }, "light")).toEqual({
        "--tg-bg": "#f0f0f0",
        "--tg-surface": "#ffffff",
      });
    });

    it("the rule does not depend on the scheme Telegram names", () => {
      const p = { bg_color: "#000000", secondary_bg_color: "#1c1c1d" };
      expect(themeFromTelegram(p, "light")).toEqual(themeFromTelegram(p, "dark"));
    });
  });

  it("returns nothing when Telegram supplies no params at all", () => {
    expect(themeFromTelegram({}, "light")).toEqual({});
    expect(themeFromTelegram({}, "dark")).toEqual({});
  });

  it("with partial params: maps what is there and swaps nothing", () => {
    expect(themeFromTelegram({ bg_color: "#000000" }, "dark")).toEqual({ "--tg-surface": "#000000" });
    expect(themeFromTelegram({ secondary_bg_color: "#ffffff" }, "dark")).toEqual({ "--tg-bg": "#ffffff" });
    expect(themeFromTelegram({ text_color: "#ffffff", button_color: "#2481cc" }, "dark")).toEqual({
      "--tg-text": "#ffffff",
      "--tg-button": "#2481cc",
    });
  });

  it("leaves unparseable colours alone", () => {
    expect(themeFromTelegram({ bg_color: "nope", secondary_bg_color: "#000000" }, "dark")).toEqual({
      "--tg-bg": "#000000",
      "--tg-surface": "nope",
    });
  });
});

describe("applyTheme", () => {
  const root = document.documentElement;
  afterEach(() => {
    root.removeAttribute("data-tg");
    root.removeAttribute("data-theme");
    root.removeAttribute("style");
  });

  it("writes the variables and marks the document as Telegram with its scheme", () => {
    applyTheme({ "--tg-bg": "#222222" }, "dark");
    expect(root.style.getPropertyValue("--tg-bg")).toBe("#222222");
    expect(root.hasAttribute("data-tg")).toBe(true);
    expect(root.getAttribute("data-theme")).toBe("dark");
  });

  it("drops variables a later theme no longer supplies", () => {
    applyTheme({ "--tg-bg": "#222222", "--tg-text": "#ffffff" }, "dark");
    applyTheme({ "--tg-text": "#000000" }, "light");
    expect(root.style.getPropertyValue("--tg-bg")).toBe("");
    expect(root.style.getPropertyValue("--tg-text")).toBe("#000000");
    expect(root.getAttribute("data-theme")).toBe("light");
  });
});
