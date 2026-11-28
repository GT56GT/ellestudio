import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { UserRow } from "@/lib/types";

let shell: "desktop" | "mobile" = "desktop";
vi.mock("@/app/useShell", () => ({ useShell: () => shell }));

const api = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/lib/api", async () => ({ ...(await vi.importActual<typeof import("@/lib/api")>("@/lib/api")), get: api.get }));

import { ApiError } from "@/lib/api";
import { UsersPage } from "./UsersPage";

function row(extra: Partial<UserRow> = {}): UserRow {
  return {
    id: 1001,
    joined: true,
    joined_at: "2026-10-01T00:00:00Z",
    voice: "Ada",
    readings: 120,
    spoken_chars: 50_000,
    bonus: 2500,
    referrals: 3,
    today_chars: 800,
    today_secs: 30,
    banned: false,
    updated_at: new Date(Date.now() - 3_600_000).toISOString(),
    ...extra,
  };
}

interface Page {
  users: UserRow[];
  total: number;
  page: number;
  page_size: number;
}

function serve(page: Partial<Page> = {}) {
  const users = page.users ?? [row(), row({ id: 1002, voice: "", banned: true }), row({ id: 1003, joined: false })];
  api.get.mockImplementation(async () => ({ users, total: users.length, page: 1, page_size: 50, ...page }));
}

let client: QueryClient;
function show() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <UsersPage />
    </QueryClientProvider>,
  );
}

const lastQuery = () => {
  const calls = api.get.mock.calls.filter(([p]) => String(p).startsWith("/api/users"));
  return new URLSearchParams(String(calls[calls.length - 1][0]).split("?")[1]);
};

beforeEach(() => {
  api.get.mockReset();
  shell = "desktop";
  window.location.hash = "#/users";
});
afterEach(cleanup);

describe("UsersPage", () => {
  it("shows a table on desktop with every column from the old page", async () => {
    serve();
    show();
    const table = await screen.findByRole("table");
    for (const h of ["User ID", "Voice", "Today", "Readings", "Bonus", "Invited", "Last active"]) {
      expect(within(table).getByRole("columnheader", { name: h })).toBeTruthy();
    }
    expect(within(table).getByRole("link", { name: /1001/ }).getAttribute("href")).toBe("#/users/1001");
    expect(within(table).getAllByText("Ada").length).toBe(2);
    expect(within(table).getByText("Default")).toBeTruthy();
    expect(within(table).getByText("Banned")).toBeTruthy();
    expect(within(table).getByText("Groups only")).toBeTruthy();
    expect(screen.getByText("3 people")).toBeTruthy();
  });

  it("shows stacked cards, not a table, on the phone shell", async () => {
    shell = "mobile";
    serve();
    show();
    const list = await screen.findByRole("list", { name: "People" });
    expect(screen.queryByRole("table")).toBeNull();
    const cards = within(list).getAllByRole("listitem");
    expect(cards.length).toBe(3);
    expect(within(cards[0]).getByRole("link", { name: /1001/ }).getAttribute("href")).toBe("#/users/1001");
    expect(within(cards[0]).getByText("Readings")).toBeTruthy();
    expect(within(cards[1]).getByText("Banned")).toBeTruthy();
  });

  it("keeps long names and big numbers inside the card, with the full text in a title", async () => {
    shell = "mobile";
    const voice = "A".repeat(60);
    serve({ users: [row({ id: 1234567890123, voice, readings: 12_345_678_901, bonus: 1_000_000_000, today_chars: 1_000_000, referrals: 1_234_567 })] });
    show();
    const list = await screen.findByRole("list", { name: "People" });
    const card = within(list).getAllByRole("listitem")[0];
    expect(card.querySelector(`[title="${voice}"]`)).toBeTruthy();
    expect(card.querySelector('[title="1234567890123"]')).toBeTruthy();
    expect(card.querySelector('[title="12,345,678,901"]')).toBeTruthy();
    expect(card.querySelector('[title="1,000,000,000"]')).toBeTruthy();
    // Every value can shrink and is cut off or wrapped: nothing pushes the card wider than the screen.
    expect(card.className).toContain("min-w-0");
    for (const dd of card.querySelectorAll("dd")) expect(dd.className).toMatch(/truncate|break-/);
    expect(card.querySelector("a")!.className).toMatch(/break-all|truncate/);
    expect(list.className).not.toContain("overflow-x");
    expect(list.querySelector('[class*="overflow-x"]')).toBeNull();
  });

  it("looks up one person by ID, and shows the API's message when the ID is not a number", async () => {
    const user = userEvent.setup();
    serve();
    show();
    await screen.findByRole("table");
    api.get.mockImplementation(async () => {
      throw new ApiError(400, "That isn't a Telegram user ID. Use numbers only.");
    });
    await user.type(screen.getByRole("searchbox", { name: "Telegram user ID" }), "abc");
    await user.click(screen.getByRole("button", { name: "Find" }));
    expect(await screen.findByText("That isn't a Telegram user ID. Use numbers only.")).toBeTruthy();
    expect(lastQuery().get("q")).toBe("abc");
    expect(lastQuery().get("page")).toBe("1");
    // The old way back to the full list.
    api.get.mockReset();
    serve();
    await user.click(screen.getByRole("button", { name: "Show everyone" }));
    expect(await screen.findByRole("table")).toBeTruthy();
    expect(lastQuery().has("q")).toBe(false);
  });

  it("says who nobody is when the ID has not used Ellie", async () => {
    window.location.hash = "#/users?q=77";
    serve({ users: [], total: 0 });
    show();
    expect(await screen.findByText("Nobody with ID 77 has used Ellie.")).toBeTruthy();
  });

  it("filters to banned people and says so when there are none", async () => {
    const user = userEvent.setup();
    serve();
    show();
    await screen.findByRole("table");
    serve({ users: [], total: 0 });
    await user.click(screen.getByRole("button", { name: /Show/ }));
    await user.click(screen.getByRole("option", { name: "Banned now" }));
    expect(await screen.findByText("Nobody is banned.")).toBeTruthy();
    expect(lastQuery().get("filter")).toBe("banned");
  });

  it("sorts by the three orders the old page had", async () => {
    const user = userEvent.setup();
    serve();
    show();
    await screen.findByRole("table");
    await user.click(screen.getByRole("button", { name: /Sort by/ }));
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Recently active", "Most readings", "Most bonus characters"]);
    await user.click(screen.getByRole("option", { name: "Most readings" }));
    await waitFor(() => expect(lastQuery().get("sort")).toBe("readings"));
  });

  it("pages through the list", async () => {
    const user = userEvent.setup();
    serve({ total: 120, page_size: 50 });
    show();
    await screen.findByRole("table");
    expect(screen.getByText("120 people")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() => expect(lastQuery().get("page")).toBe("2"));
    expect(screen.getByRole("button", { name: "Previous page" })).toHaveProperty("disabled", false);
  });

  it("shows the API's message when the list will not load, and tries again on request", async () => {
    const user = userEvent.setup();
    api.get.mockRejectedValue(new ApiError(500, "The database is busy."));
    show();
    expect(await screen.findByText("The database is busy.")).toBeTruthy();
    serve();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("table")).toBeTruthy();
  });

  it("keeps the list when a refresh fails, with the error shown above it", async () => {
    serve();
    show();
    await screen.findByRole("table");
    api.get.mockRejectedValue(new ApiError(500, "The database is busy."));
    await client.invalidateQueries({ queryKey: ["users"] });
    expect(await screen.findByText("The database is busy.")).toBeTruthy();
    expect(screen.getByRole("table")).toBeTruthy();
  });
});
