import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const tg = vi.hoisted(() => ({ inside: false }));
vi.mock("@/lib/telegram", () => ({ isTelegram: () => tg.inside }));
vi.mock("@/lib/api", () => ({ get: vi.fn().mockResolvedValue({ bot: null, bot_online: false }) }));

import { Page } from "./Page";

function show() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Page title="Settings" lede="Limits and the emergency pause." back={{ label: "Users", to: "/users" }}>
        x
      </Page>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  tg.inside = false;
});

describe("Page header", () => {
  it("in a browser: the title, its lede and the breadcrumb", () => {
    show();
    const h = screen.getByRole("heading", { level: 1, name: "Settings" });
    expect(h.className).not.toContain("sr-only");
    expect(h.className).toContain("text-xl");
    expect(screen.getByText("Limits and the emergency pause.")).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Breadcrumb" })).toBeTruthy();
  });

  // Telegram's WebApp API can only colour its header, not title it, so the page keeps a compact
  // visible title of its own. The lede and the breadcrumb stay out (BackButton does the breadcrumb's job).
  it("inside Telegram: a compact visible title, no lede, no breadcrumb", () => {
    tg.inside = true;
    show();
    const h = screen.getByRole("heading", { level: 1, name: "Settings" });
    expect(h.className).not.toContain("sr-only");
    expect(h.className).toContain("text-lg");
    expect(screen.queryByText("Limits and the emergency pause.")).toBeNull();
    expect(screen.queryByRole("navigation", { name: "Breadcrumb" })).toBeNull();
  });
});
