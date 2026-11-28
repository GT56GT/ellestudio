import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ signedIn: false }));

vi.mock("@/lib/telegram", () => ({
  launchData: () => "query_id=AA",
  loadTelegram: () => Promise.resolve(null),
  isTelegram: () => true,
  useBackButton: () => {},
}));
vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return {
    ...actual,
    signInWithTelegramApp: vi.fn(async () => {
      state.signedIn = true;
    }),
    get: vi.fn(async (path: string) => {
      if (path === "/api/me") {
        if (!state.signedIn) throw new actual.ApiError(401, "no");
        return { admin: { id: 1, name: "Ada" }, admin_ids: [1], expires_at: "" };
      }
      if (path === "/api/auth/config") return { bot_username: "ellie_bot" };
      return { bot: null, bot_online: false };
    }),
  };
});
vi.mock("@/features/overview/OverviewPage", () => ({ OverviewPage: () => <p>Overview page</p> }));

import { App } from "./App";

describe("Telegram launch", () => {
  it("lands on Overview, not not-found, once the launch hash is cleared", async () => {
    // replaceState, like Telegram's own launch: no hashchange event fires for it.
    window.history.replaceState(null, "", "#tgWebAppData=query_id%3DAA&tgWebAppVersion=8");
    render(
      <QueryClientProvider client={new QueryClient()}>
        <App />
      </QueryClientProvider>,
    );
    expect(await screen.findByText("Overview page")).toBeTruthy();
    expect(screen.queryByText("Page not found")).toBeNull();
    expect(window.location.hash).toBe("#/");
  });
});
