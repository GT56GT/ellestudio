import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/telegram", () => ({
  launchData: () => null,
  loadTelegram: () => Promise.resolve(null),
  isTelegram: () => false,
  useBackButton: () => {},
}));
vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return {
    ...actual,
    get: vi.fn(async (path: string) => {
      if (path === "/api/me") return { admin: { id: 1, name: "Ada" }, admin_ids: [1], expires_at: "" };
      if (path === "/api/auth/config") return { bot_username: "ellie_bot" };
      return { bot: null, bot_online: false };
    }),
  };
});

vi.mock("@/features/audit/AuditPage", () => ({ AuditPage: () => <p>Audit page</p> }));
vi.mock("@/features/sessions/SessionsPage", () => ({ SessionsPage: () => <p>Sessions page</p> }));
vi.mock("@/features/overview/OverviewPage", () => ({ OverviewPage: () => <p>Overview page</p> }));

import { App } from "./App";

afterEach(cleanup);
beforeEach(() => {
  window.location.hash = "#/";
});

function renderApp() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <App />
    </QueryClientProvider>,
  );
}

describe("unknown routes", () => {
  it("render the not-found page, with a way back to Overview", async () => {
    window.location.hash = "#/nope/at/all";
    renderApp();
    expect(await screen.findByRole("heading", { name: "Page not found" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Back to Overview" }));
    expect(window.location.hash).toBe("#/");
    expect(await screen.findByText("Overview page")).toBeTruthy();
    expect(screen.queryByText("Page not found")).toBeNull();
  });

  it.each([
    ["/audit", "Audit page"],
    ["/audit?action=user_banned", "Audit page"],
    ["/sessions", "Sessions page"],
  ])("%s loads its screen on demand", async (hash, text) => {
    window.location.hash = `#${hash}`;
    renderApp();
    expect(await screen.findByText(text)).toBeTruthy();
    expect(screen.queryByText("Page not found")).toBeNull();
  });
});
