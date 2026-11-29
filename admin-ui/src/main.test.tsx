import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const tg = vi.hoisted(() => ({ inside: false }));
const rendered = vi.hoisted(() => ({ themeAtRender: null as string | null }));
vi.mock("@/lib/telegram", () => ({ isTelegram: () => tg.inside, loadTelegram: () => Promise.resolve(null) }));
vi.mock("./App", () => ({ App: () => null }));
vi.mock("react-dom/client", () => ({
  createRoot: () => ({
    render: () => {
      rendered.themeAtRender = document.documentElement.getAttribute("data-theme");
    },
  }),
}));

const root = document.documentElement;
beforeEach(() => {
  vi.resetModules();
  document.body.innerHTML = '<div id="root"></div>';
  rendered.themeAtRender = null;
});
afterEach(() => {
  localStorage.clear();
  root.removeAttribute("data-theme");
  tg.inside = false;
});

describe("startup (main.tsx)", () => {
  it("applies the saved theme in a browser before the first render", async () => {
    localStorage.setItem("ellie-theme", "dark");
    await import("./main");
    expect(rendered.themeAtRender).toBe("dark");
  });

  it("leaves the theme to Telegram inside Telegram", async () => {
    tg.inside = true;
    localStorage.setItem("ellie-theme", "light");
    await import("./main");
    expect(rendered.themeAtRender).toBeNull();
  });
});
