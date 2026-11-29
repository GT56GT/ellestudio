import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BotStatus } from "@/lib/types";

const api = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/lib/api", () => ({ get: api.get }));

import { StatusPill } from "./StatusPill";

const hour = 3_600_000;
function bot(extra: Partial<BotStatus> = {}): BotStatus {
  return {
    instance: "main",
    version: "1.2.3",
    started_at: new Date(Date.now() - hour).toISOString(),
    at: new Date().toISOString(),
    running: 0,
    slots: 2,
    queued: 0,
    queue_limit: 10,
    limits: {} as BotStatus["limits"],
    ...extra,
  };
}

let client: QueryClient;
function show(payload: { bot: BotStatus | null; bot_online: boolean }) {
  api.get.mockResolvedValue(payload);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <StatusPill />
    </QueryClientProvider>,
  );
}

afterEach(cleanup);
beforeEach(() => {
  api.get.mockReset();
});

describe("StatusPill", () => {
  it("shows live", async () => {
    show({ bot: bot(), bot_online: true });
    expect(await screen.findByText("Live")).toBeTruthy();
    expect(api.get).toHaveBeenCalledWith("/api/status");
  });

  it("shows paused by an admin", async () => {
    show({ bot: bot({ admin_paused: true }), bot_online: true });
    expect(await screen.findByText("Paused by an admin")).toBeTruthy();
  });

  it("shows paused when the breaker pause is still in the future", async () => {
    show({ bot: bot({ paused_until: new Date(Date.now() + 5 * 60_000).toISOString() }), bot_online: true });
    expect(await screen.findByText("Paused")).toBeTruthy();
  });

  it("is live when the breaker pause has passed", async () => {
    show({ bot: bot({ paused_until: new Date(Date.now() - 60_000).toISOString() }), bot_online: true });
    expect(await screen.findByText("Live")).toBeTruthy();
  });

  it("shows offline when the bot has gone quiet", async () => {
    show({ bot: bot(), bot_online: false });
    expect(await screen.findByText("Offline")).toBeTruthy();
  });

  it("shows no word yet when the bot has never reported", async () => {
    show({ bot: null, bot_online: false });
    expect(await screen.findByText("No word yet")).toBeTruthy();
  });

  it("says it is checking before the first answer", () => {
    api.get.mockReturnValue(new Promise(() => {}));
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <StatusPill />
      </QueryClientProvider>,
    );
    expect(screen.getByText("Checking")).toBeTruthy();
  });

  it("says it can't check when /api/status fails before any answer, not Checking forever", async () => {
    api.get.mockRejectedValue(new Error("Can't reach the panel."));
    const c = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={c}>
        <StatusPill />
      </QueryClientProvider>,
    );
    expect(await screen.findByText("Can't check")).toBeTruthy();
    expect(screen.queryByText("Checking")).toBeNull();
  });

  it("stops saying Live when a later check fails, and says why when opened", async () => {
    show({ bot: bot(), bot_online: true });
    expect(await screen.findByText("Live")).toBeTruthy();
    api.get.mockRejectedValue(new Error("Can't reach the panel."));
    await act(() => client.refetchQueries({ queryKey: ["status"] }));
    expect(await screen.findByText("Can't check")).toBeTruthy();
    expect(screen.queryByText("Live")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /Can't check/ }));
    expect(await screen.findByText(/Can't reach the panel\./)).toBeTruthy();
  });

  it("goes back to the bot's state once a check succeeds again", async () => {
    api.get.mockRejectedValue(new Error("down"));
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <StatusPill />
      </QueryClientProvider>,
    );
    expect(await screen.findByText("Can't check")).toBeTruthy();
    api.get.mockResolvedValue({ bot: bot(), bot_online: true });
    await act(() => client.refetchQueries({ queryKey: ["status"] }));
    expect(await screen.findByText("Live")).toBeTruthy();
  });
});
