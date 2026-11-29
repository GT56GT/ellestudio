import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GroupRow } from "@/lib/types";

let shell: "desktop" | "mobile" = "desktop";
vi.mock("@/app/useShell", () => ({ useShell: () => shell }));

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("@/lib/api", async () => ({ ...(await vi.importActual<typeof import("@/lib/api")>("@/lib/api")), get: api.get, post: api.post }));

import { ApiError } from "@/lib/api";
import { ToastProvider } from "@/components/Toast";
import { GroupsPage } from "./GroupsPage";

function row(extra: Partial<GroupRow> = {}): GroupRow {
  return {
    id: -1001234567890,
    type: "supergroup",
    title: "Book club",
    status: "member",
    blocked: false,
    added_by: 2002,
    today_chars: 1500,
    today_secs: 90,
    settings: {},
    created_at: "2026-10-01T08:00:00Z",
    ...extra,
  };
}

interface Page {
  groups: GroupRow[];
  total: number;
  page: number;
  page_size: number;
}

function serve(page: Partial<Page> = {}) {
  const groups = page.groups ?? [
    row(),
    row({ id: -1002, title: "Spam den", blocked: true, added_by: 0 }),
    row({ id: -1003, title: "Old chat", status: "left" }),
    row({ id: -1004, title: "Guests", status: "guest" }),
  ];
  api.get.mockImplementation(async () => ({ groups, total: groups.length, page: 1, page_size: 50, ...page }));
}

let client: QueryClient;
function show() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <GroupsPage />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

const lastQuery = () => {
  const calls = api.get.mock.calls.filter(([p]) => String(p).startsWith("/api/groups"));
  return new URLSearchParams(String(calls[calls.length - 1][0]).split("?")[1]);
};

beforeEach(() => {
  api.get.mockReset();
  api.post.mockReset();
  shell = "desktop";
  window.location.hash = "#/groups";
});
afterEach(cleanup);

describe("GroupsPage", () => {
  it("shows a table with every column from the old page and the four statuses", async () => {
    serve();
    show();
    const table = await screen.findByRole("table");
    for (const h of ["Group", "Status", "Read today", "Transcribed today", "Added by", "First seen"]) {
      expect(within(table).getByRole("columnheader", { name: h })).toBeTruthy();
    }
    expect(within(table).getByText("Book club")).toBeTruthy();
    expect(within(table).getAllByText("-1001234567890").length).toBeGreaterThan(0);
    expect(within(table).getByText("In the group")).toBeTruthy();
    expect(within(table).getByText("Blocked")).toBeTruthy();
    expect(within(table).getByText("Left")).toBeTruthy();
    expect(within(table).getByText("Guest replies only")).toBeTruthy();
    expect(within(table).getAllByText("1,500").length).toBeGreaterThan(0);
    expect(within(table).getAllByText("1.5 min").length).toBeGreaterThan(0);
    expect(within(table).getAllByRole("link", { name: "2002" })[0].getAttribute("href")).toBe("#/users/2002");
    expect(within(table).getAllByText("Unknown").length).toBe(1);
    expect(screen.getByText("4 chats")).toBeTruthy();
  });

  it("calls a group with no title Untitled chat", async () => {
    serve({ groups: [row({ title: "" })] });
    show();
    expect(await screen.findByText("Untitled chat")).toBeTruthy();
  });

  it("says so when Ellie is in no group", async () => {
    serve({ groups: [], total: 0 });
    show();
    expect(await screen.findByText("Ellie hasn't been added to any group yet.")).toBeTruthy();
  });

  it("opens a group's settings, and Pause Ellie here then Save posts settings.paused true with a reason", async () => {
    const user = userEvent.setup();
    serve();
    api.post.mockResolvedValue({ settings: { paused: true } });
    show();
    const table = await screen.findByRole("table");
    const first = within(table).getAllByRole("button", { name: /^Settings/ })[0];
    expect(first.getAttribute("aria-expanded")).toBe("false");
    await user.click(first);
    expect(first.getAttribute("aria-expanded")).toBe("true");
    for (const l of ["Pause Ellie here", "Only group admins can use Ellie", "Turn off reading aloud", "Turn off transcription"]) {
      expect((await screen.findByRole("switch", { name: l })).getAttribute("aria-checked")).toBe("false");
    }
    await user.click(screen.getByRole("switch", { name: "Pause Ellie here" }));
    expect(screen.getByRole("switch", { name: "Pause Ellie here" }).getAttribute("aria-checked")).toBe("true");
    await user.click(screen.getByRole("button", { name: "Save settings" }));
    const dialog = await screen.findByRole("dialog", { name: "Settings for Book club" });
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "  they asked us  " } });
    await user.click(within(dialog).getByRole("button", { name: "Save settings" }));
    await waitFor(() => expect(api.post).toHaveBeenCalled());
    expect(api.post).toHaveBeenCalledWith("/api/groups/-1001234567890/settings", { settings: { paused: true }, reason: "they asked us" });
    expect(await screen.findByText("Saved settings for Book club.")).toBeTruthy();
  });

  it("sends the limits as numbers, with 0 meaning the studio's, and stops numbers over the server's caps", async () => {
    const user = userEvent.setup();
    serve({ groups: [row({ settings: { daily_chars: 5000, max_chars: 0 } })] });
    api.post.mockResolvedValue({ settings: {} });
    show();
    await user.click((await screen.findAllByRole("button", { name: /^Settings/ }))[0]);
    const daily = screen.getByLabelText("Characters a day for the group") as HTMLInputElement;
    const max = screen.getByLabelText("Longest text one message can read") as HTMLInputElement;
    expect(daily.value).toBe("5000");
    expect(max.value).toBe("");
    expect(max.placeholder).toBe("Studio limit");
    await user.clear(daily);
    await user.type(daily, "12ab3");
    expect(daily.value).toBe("123");
    await user.type(max, "10001");
    await user.click(screen.getByRole("button", { name: "Save settings" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "too long" } });
    const confirm = within(dialog).getByRole("button", { name: "Save settings" }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    expect(confirm.title).toMatch(/10,000/);
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    const m = screen.getByLabelText("Longest text one message can read");
    await user.clear(m);
    await user.type(m, "2000");
    await user.click(screen.getByRole("button", { name: "Save settings" }));
    const d2 = await screen.findByRole("dialog");
    fireEvent.change(within(d2).getByLabelText("Reason"), { target: { value: "lower limits" } });
    await user.click(within(d2).getByRole("button", { name: "Save settings" }));
    await waitFor(() => expect(api.post).toHaveBeenCalled());
    expect(api.post).toHaveBeenCalledWith("/api/groups/-1001234567890/settings", { settings: { daily_chars: 123, max_chars: 2000 }, reason: "lower limits" });
  });

  it("shows the API's message inside the settings dialog when saving fails", async () => {
    const user = userEvent.setup();
    serve();
    api.post.mockRejectedValue(new ApiError(400, "Limits must be 0 (the studio's) or positive, and not absurdly large."));
    show();
    await user.click((await screen.findAllByRole("button", { name: /^Settings/ }))[0]);
    await user.click(screen.getByRole("button", { name: "Save settings" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "try it" } });
    await user.click(within(dialog).getByRole("button", { name: "Save settings" }));
    expect((await within(dialog).findByRole("alert")).textContent).toContain("Limits must be 0");
  });

  it("Block uses the danger confirm (a drag handle, no plain button), and posts the reason", async () => {
    const user = userEvent.setup();
    serve();
    api.post.mockResolvedValue({ blocked: true, left: true });
    show();
    const table = await screen.findByRole("table");
    expect(within(table).getAllByRole("button", { name: /^Block/ }).length).toBe(3);
    await user.click(within(table).getAllByRole("button", { name: /^Block/ })[0]);
    const dialog = await screen.findByRole("dialog", { name: "Block Book club" });
    expect(within(dialog).getByText(/Ellie leaves the group now/)).toBeTruthy();
    expect(within(dialog).getByRole("slider", { name: "Block group" })).toBeTruthy();
    expect(within(dialog).queryByRole("button", { name: "Block group" })).toBeNull();
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "spam links" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/groups/-1001234567890/block", { reason: "spam links" }));
    expect(await screen.findByText("Book club is blocked and Ellie has left it.")).toBeTruthy();
  });

  it("Unblock is a plain confirm and posts to unblock", async () => {
    const user = userEvent.setup();
    serve();
    api.post.mockResolvedValue({ blocked: false, left: false });
    show();
    await user.click(await screen.findByRole("button", { name: "Unblock Spam den" }));
    const dialog = await screen.findByRole("dialog", { name: "Unblock Spam den" });
    expect(within(dialog).queryByRole("slider")).toBeNull();
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "sorted out" } });
    await user.click(within(dialog).getByRole("button", { name: "Unblock group" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/groups/-1002/unblock", { reason: "sorted out" }));
    expect(await screen.findByText("Spam den is unblocked.")).toBeTruthy();
  });

  it("refetches the list after an action", async () => {
    const user = userEvent.setup();
    serve();
    api.post.mockResolvedValue({ blocked: false, left: false });
    show();
    await user.click(await screen.findByRole("button", { name: "Unblock Spam den" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "sorted out" } });
    const before = api.get.mock.calls.length;
    await user.click(within(dialog).getByRole("button", { name: "Unblock group" }));
    await waitFor(() => expect(api.get.mock.calls.length).toBeGreaterThan(before));
  });

  it("shows stacked cards, not a table, on the phone shell, each with its settings and actions", async () => {
    shell = "mobile";
    serve();
    show();
    const list = await screen.findByRole("list", { name: "Groups" });
    expect(screen.queryByRole("table")).toBeNull();
    const cards = within(list).getAllByRole("listitem");
    expect(cards.length).toBe(4);
    expect(within(cards[0]).getByText("Read today")).toBeTruthy();
    expect(within(cards[0]).getByRole("button", { name: /^Settings/ })).toBeTruthy();
    expect(within(cards[0]).getByRole("button", { name: "Block Book club" })).toBeTruthy();
    expect(within(cards[1]).getByRole("button", { name: "Unblock Spam den" })).toBeTruthy();
  });

  it("keeps a 60-character title, a 13-digit chat ID and big numbers inside the card", async () => {
    shell = "mobile";
    const title = "T".repeat(60);
    serve({ groups: [row({ title, id: -1001234567890, today_chars: 1_000_000_000, added_by: 1234567890123 })] });
    show();
    const list = await screen.findByRole("list", { name: "Groups" });
    const card = within(list).getAllByRole("listitem")[0];
    expect(card.querySelector(`[title="${title}"]`)).toBeTruthy();
    expect(card.querySelector('[title="-1001234567890"]')).toBeTruthy();
    expect(card.querySelector('[title="1,000,000,000"]')).toBeTruthy();
    expect(card.className).toContain("min-w-0");
    expect(list.className).not.toContain("overflow-x");
    expect(list.querySelector('[class*="overflow-x"]')).toBeNull();
    for (const dd of card.querySelectorAll("dd")) expect(dd.className).toMatch(/truncate|break-|wrap-/);
  });

  it("phone settings: the switches open inside the card and nothing scrolls sideways", async () => {
    const user = userEvent.setup();
    shell = "mobile";
    serve();
    show();
    const list = await screen.findByRole("list", { name: "Groups" });
    await user.click(within(within(list).getAllByRole("listitem")[0]).getByRole("button", { name: /^Settings/ }));
    expect(await within(list).findByRole("switch", { name: "Turn off transcription" })).toBeTruthy();
    expect(list.querySelector('[class*="overflow-x"]')).toBeNull();
  });

  it("pages through the list", async () => {
    const user = userEvent.setup();
    serve({ total: 120, page_size: 50 });
    show();
    await screen.findByRole("table");
    expect(screen.getByText("120 chats")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() => expect(lastQuery().get("page")).toBe("2"));
  });

  it("reads the page number from the route", async () => {
    window.location.hash = "#/groups?page=3";
    serve({ total: 200, page_size: 50 });
    show();
    await screen.findByRole("table");
    expect(lastQuery().get("page")).toBe("3");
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
    await client.invalidateQueries({ queryKey: ["groups"] });
    expect(await screen.findByText("The database is busy.")).toBeTruthy();
    expect(screen.getByRole("table")).toBeTruthy();
  });
});
