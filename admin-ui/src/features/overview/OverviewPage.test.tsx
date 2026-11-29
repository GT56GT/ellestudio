import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BotStatus, Day, Overview } from "@/lib/types";

const api = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/lib/api", () => ({ get: api.get }));

import { OverviewPage } from "./OverviewPage";

function bot(extra: Partial<BotStatus> = {}): BotStatus {
  return {
    instance: "main",
    version: "1.2.3",
    started_at: new Date(Date.now() - 3_600_000).toISOString(),
    at: new Date().toISOString(),
    running: 1,
    slots: 4,
    queued: 2,
    queue_limit: 20,
    limits: {
      user_chars: 5000,
      user_audio_secs: 300,
      user_creations: 3,
      user_dicts: 3,
      max_tts_chars: 2000,
      studio_chars: 35_000,
      studio_audio_secs: 7200,
      group_chars: 3000,
      group_secs: 120,
      groups_total_chars: 20_000,
      groups_total_secs: 600,
      group_cooldown_secs: 30,
      referral_bonus: 1000,
      referral_daily_cap: 5,
    },
    ...extra,
  };
}

// 30 days, oldest first. The last 7 are i = 23..29.
const days: Day[] = Array.from({ length: 30 }, (_, i) => ({
  day: `2026-11-${String(i + 1).padStart(2, "0")}`,
  active: 10 + i,
  new: i % 4,
  from_groups: i % 2,
  from_invites: i % 3 === 0 ? 1 : 0,
  readings: 100 + i * 3,
  chars: 1000,
  limit_users: i % 5 === 0 ? 1 : 0,
  guest_invites: 0,
}));

function overview(extra: Partial<Overview> = {}): Overview {
  return {
    bot: bot(),
    bot_online: true,
    studio_chars: 24_180,
    studio_secs: 600,
    groups_chars: 4200,
    days,
    week_active: 57,
    users: 1234,
    joined: 900,
    groups: 3,
    ...extra,
  };
}

function serve(o: Overview) {
  api.get.mockImplementation(async (path: string) => (path === "/api/overview" ? o : { bot: o.bot, bot_online: o.bot_online }));
}

let client: QueryClient;
function show() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <OverviewPage />
    </QueryClientProvider>,
  );
}

const overviewCalls = () => api.get.mock.calls.filter(([p]) => p === "/api/overview").length;

beforeEach(() => {
  api.get.mockReset();
  window.innerWidth = 1280;
});
afterEach(cleanup);

describe("OverviewPage", () => {
  it("shows today's characters against the studio cap", async () => {
    serve(overview());
    show();
    expect(await screen.findByText("24,180")).toBeTruthy();
    expect(screen.getByText(/of 35,000 characters/)).toBeTruthy();
    expect(screen.getByRole("meter").getAttribute("aria-valuenow")).toBe("24180");
    expect(screen.getByText("69% used")).toBeTruthy();
  });

  it("shows four stat cards with the week's figures", async () => {
    serve(overview());
    show();
    const card = async (name: RegExp) => within(await screen.findByRole("group", { name }));
    expect((await card(/people used ellie this week/i)).getByText("57")).toBeTruthy();
    expect((await card(/readings this week/i)).getByText("1,246")).toBeTruthy();
    expect((await card(/new people this week/i)).getByText("10")).toBeTruthy();
    expect((await card(/hit their daily limit/i)).getByText("1")).toBeTruthy();
    expect(screen.getAllByRole("group", { name: /this week|daily limit/i }).length).toBe(4);
  });

  it("charts readings against active people, and the sources of new people", async () => {
    serve(overview());
    show();
    expect(await screen.findByRole("img", { name: /readings and active people/i })).toBeTruthy();
    expect(await screen.findByRole("img", { name: /where new people came from/i })).toBeTruthy();
    const row = (label: string) => screen.getByText(label).closest("li")!.textContent;
    expect(row("Saw Ellie in a group")).toContain("4");
    expect(row("Invited by a friend")).toContain("2");
    expect(row("Found Ellie directly")).toContain("4");
  });

  it("keeps the legacy facts: queue, transcription, group reading, totals and limits", async () => {
    serve(overview());
    show();
    expect(await screen.findByText("1 of 4")).toBeTruthy();
    expect(screen.getByText("Voice jobs running")).toBeTruthy();
    expect(screen.getByText("Waiting in line, up to 20")).toBeTruthy();
    expect(screen.getByText("10 min of 120 min")).toBeTruthy();
    expect(screen.getByText("4,200 of 20,000")).toBeTruthy();
    expect(screen.getByText(/1,234 people have used Ellie, 900 of them in the private chat/)).toBeTruthy();
    expect(screen.getByText(/Ellie is in 3 groups/)).toBeTruthy();
    const limits = within(screen.getByRole("region", { name: "Daily limits" }));
    expect(limits.getByText("Each person").nextElementSibling!.textContent).toBe("5,000 characters, 5 min transcribed");
    expect(limits.getByText("Everyone together").nextElementSibling!.textContent).toBe("35,000 characters, 120 min transcribed");
  });

  it("with no word from the bot: says so, with no meter and no crash", async () => {
    serve(overview({ bot: null, bot_online: false }));
    show();
    expect(await screen.findByText("No word from Ellie yet")).toBeTruthy();
    expect(screen.queryByRole("meter")).toBeNull();
    expect(screen.getByText("24,180")).toBeTruthy();
    expect(screen.getAllByRole("group", { name: /this week|daily limit/i }).length).toBe(4);
    expect(screen.getByText(/hasn't reported its limits yet/)).toBeTruthy();
  });

  it("shows no meter when the bot reports no studio cap", async () => {
    const b = bot();
    b.limits.studio_chars = 0;
    serve(overview({ bot: b }));
    show();
    expect(await screen.findByText(/characters read today, with no studio-wide cap/)).toBeTruthy();
    expect(screen.queryByRole("meter")).toBeNull();
  });

  it("warns, with words, when the breaker has paused voice work", async () => {
    serve(overview({ bot: bot({ paused_until: new Date(Date.now() + 5 * 60_000).toISOString() }) }));
    show();
    expect(await screen.findByText(/Paused for \d+ min/)).toBeTruthy();
    expect(screen.getByText(/Cartesia kept failing/)).toBeTruthy();
  });

  it("says in words when the studio is nearly out of characters", async () => {
    serve(overview({ studio_chars: 33_000 }));
    show();
    expect(await screen.findByText("94% used")).toBeTruthy();
    expect(screen.getByText("Almost out")).toBeTruthy();
  });

  it("shows a loading state first", () => {
    api.get.mockImplementation(() => new Promise(() => {}));
    show();
    expect(screen.getByRole("status", { name: "Loading" })).toBeTruthy();
  });

  it("shows a failure with a way to retry", async () => {
    api.get.mockRejectedValue(new Error("Can't reach the panel."));
    show();
    expect(await screen.findByText("Can't reach the panel.")).toBeTruthy();
    serve(overview());
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("24,180")).toBeTruthy();
  });

  it("says so above the last numbers when a background refresh fails", async () => {
    serve(overview());
    show();
    expect(await screen.findByText("24,180")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    api.get.mockRejectedValue(new Error("Can't reach the panel."));
    await act(() => client.refetchQueries({ queryKey: ["overview"] }));
    expect(await screen.findByText("Can't reach the panel.")).toBeTruthy();
    expect(screen.getByText("24,180")).toBeTruthy(); // the old figures stay, marked by the error
    serve(overview({ studio_chars: 25_000 }));
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("25,000")).toBeTruthy();
    expect(screen.queryByText("Can't reach the panel.")).toBeNull();
  });

  it("offers pull to refresh on a phone only, and it refetches", async () => {
    window.innerWidth = 375;
    serve(overview());
    show();
    await screen.findByText("24,180");
    const before = overviewCalls();
    await userEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await vi.waitFor(() => expect(overviewCalls()).toBe(before + 1));
  });

  it("has no pull to refresh on desktop", async () => {
    serve(overview());
    show();
    await screen.findByText("24,180");
    expect(screen.queryByRole("button", { name: "Refresh" })).toBeNull();
  });
});
