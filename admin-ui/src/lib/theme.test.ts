import { afterEach, describe, expect, it } from "vitest";
import { applyTheme, themeFromTelegram } from "./theme";

describe("themeFromTelegram", () => {
  it("maps every param to its role variable (page <- secondary, surface <- section ?? bg)", () => {
    const vars = themeFromTelegram(
      {
        bg_color: "#111111",
        secondary_bg_color: "#222222",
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
      "--tg-bg": "#222222",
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
    expect(themeFromTelegram({ bg_color: "#101010", secondary_bg_color: "#202020" }, "dark")).toEqual({
      "--tg-bg": "#202020",
      "--tg-surface": "#101010",
    });
  });

  it("returns nothing when Telegram supplies nothing", () => {
    expect(themeFromTelegram({}, "light")).toEqual({});
    expect(themeFromTelegram({}, "dark")).toEqual({});
  });

  it("swaps bg and secondary on a dark scheme when bg is the lighter one (iOS)", () => {
    const vars = themeFromTelegram({ bg_color: "#ffffff", secondary_bg_color: "#000000" }, "dark");
    expect(vars["--tg-bg"]).toBe("#ffffff");
    expect(vars["--tg-surface"]).toBe("#000000");
  });

  it("swaps bg and secondary on a light scheme when bg is the darker one", () => {
    const vars = themeFromTelegram({ bg_color: "#000000", secondary_bg_color: "#ffffff" }, "light");
    expect(vars["--tg-bg"]).toBe("#000000");
    expect(vars["--tg-surface"]).toBe("#ffffff");
  });

  it("swaps bg and secondary but still prefers section_bg_color for the surface", () => {
    const vars = themeFromTelegram(
      { bg_color: "#ffffff", secondary_bg_color: "#000000", section_bg_color: "#222222" },
      "dark",
    );
    expect(vars["--tg-bg"]).toBe("#ffffff");
    expect(vars["--tg-surface"]).toBe("#222222");
  });

  it("keeps the colours when they already fit the scheme", () => {
    expect(themeFromTelegram({ bg_color: "#ffffff", secondary_bg_color: "#f0f0f0" }, "light")).toEqual({
      "--tg-bg": "#f0f0f0",
      "--tg-surface": "#ffffff",
    });
    expect(themeFromTelegram({ bg_color: "#000000", secondary_bg_color: "#1a1a1a" }, "dark")).toEqual({
      "--tg-bg": "#1a1a1a",
      "--tg-surface": "#000000",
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
