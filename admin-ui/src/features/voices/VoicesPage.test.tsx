import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { JobRow, VoiceRow } from "@/lib/types";

let shell: "desktop" | "mobile" = "desktop";
vi.mock("@/app/useShell", () => ({ useShell: () => shell }));

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("@/lib/api", async () => ({ ...(await vi.importActual<typeof import("@/lib/api")>("@/lib/api")), get: api.get, post: api.post }));

import { ApiError } from "@/lib/api";
import { ToastProvider } from "@/components/Toast";
import { VoicesPage } from "./VoicesPage";

const CARTESIA_ID = "9f1c2b3a-4d5e-6f70-8192-a3b4c5d6e7f8-9f1c2b3a-4d5e-6f70-8192-a3b4c5d6e7f8";

function row(extra: Partial<VoiceRow> = {}): VoiceRow {
  return { kind: "voice", id: "v-1", name: "Warm narrator", owner_id: 2002, created_at: "2026-10-01T08:00:00Z", ...extra };
}

function job(extra: Partial<JobRow> = {}): JobRow {
  return {
    id: 1,
    kind: "delete_voice",
    target: "v-9",
    requested_by: 77,
    status: "done",
    error: "",
    created_at: new Date(Date.now() - 3_600_000).toISOString(),
    updated_at: new Date().toISOString(),
    ...extra,
  };
}

interface Page {
  items: VoiceRow[];
  total: number;
  page: number;
  page_size: number;
  jobs: JobRow[];
}

function serve(page: Partial<Page> = {}) {
  const items = page.items ?? [row(), row({ kind: "dict", id: "d-1", name: "Place names", owner_id: 3003 }), row({ id: "v-2", name: "", owner_id: 2002 })];
  api.get.mockImplementation(async () => ({ items, total: items.length, page: 1, page_size: 50, jobs: [], ...page }));
}

let client: QueryClient;
function show() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <VoicesPage />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

const lastQuery = () => {
  const calls = api.get.mock.calls.filter(([p]) => String(p).startsWith("/api/voices"));
  return new URLSearchParams(String(calls[calls.length - 1][0]).split("?")[1]);
};

beforeEach(() => {
  api.get.mockReset();
  api.post.mockReset();
  shell = "desktop";
  window.location.hash = "#/voices";
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("VoicesPage", () => {
  it("shows a table with every column from the old page", async () => {
    serve();
    show();
    const table = await screen.findByRole("table");
    for (const h of ["Name", "Kind", "Made by", "Made"]) {
      expect(within(table).getByRole("columnheader", { name: h })).toBeTruthy();
    }
    expect(within(table).getByText("Warm narrator")).toBeTruthy();
    expect(within(table).getByText("Place names")).toBeTruthy();
    expect(within(table).getByText("Name not synced yet")).toBeTruthy();
    expect(within(table).getByText("v-1")).toBeTruthy();
    expect(within(table).getAllByText("Voice").length).toBe(2);
    expect(within(table).getByText("Dictionary")).toBeTruthy();
    expect(within(table).getAllByRole("link", { name: "2002" })[0].getAttribute("href")).toBe("#/users/2002");
    expect(within(table).getByRole("link", { name: "3003" }).getAttribute("href")).toBe("#/users/3003");
    expect(within(table).getAllByText("Oct 1").length).toBe(3);
    expect(screen.getByText("3 made through Ellie")).toBeTruthy();
  });

  it("says who has made nothing, for everyone and for one owner", async () => {
    serve({ items: [], total: 0 });
    show();
    expect(await screen.findByText("Nobody has made a voice or dictionary yet.")).toBeTruthy();
    cleanup();
    window.location.hash = "#/voices?owner=555";
    show();
    expect(await screen.findByText("User 555 hasn't made any voices or dictionaries.")).toBeTruthy();
  });

  it("asks the server for the kind and the owner, and pages", async () => {
    serve({ total: 120 });
    window.location.hash = "#/voices?kind=dict&owner=3003&page=2";
    show();
    await screen.findByRole("table");
    expect(lastQuery().get("kind")).toBe("dict");
    expect(lastQuery().get("owner")).toBe("3003");
    expect(lastQuery().get("page")).toBe("2");
    fireEvent.click(screen.getByRole("button", { name: "Show everyone's" }));
    await waitFor(() => expect(window.location.hash).toContain("page=1"));
    expect(window.location.hash).not.toContain("owner");
    expect(window.location.hash).toContain("kind=dict");
  });

  it("finds by owner and keeps the kind", async () => {
    const user = userEvent.setup();
    serve();
    window.location.hash = "#/voices?kind=voice";
    show();
    await screen.findByRole("table");
    await user.type(screen.getByRole("searchbox", { name: /Telegram user ID/ }), " 4004 ");
    await user.click(screen.getByRole("button", { name: "Find" }));
    await waitFor(() => expect(lastQuery().get("owner")).toBe("4004"));
    expect(lastQuery().get("kind")).toBe("voice");
    expect(lastQuery().get("page")).toBe("1");
  });

  it("filters by kind from the menu", async () => {
    const user = userEvent.setup();
    serve();
    show();
    await screen.findByRole("table");
    await user.click(screen.getByRole("button", { name: /Show/ }));
    await user.click(await screen.findByRole("option", { name: "Dictionaries" }));
    await waitFor(() => expect(lastQuery().get("kind")).toBe("dict"));
  });

  it("shows the server's error for a non-numeric owner, and keeps the filters so it can be fixed", async () => {
    window.location.hash = "#/voices?owner=abc";
    api.get.mockRejectedValue(new ApiError(400, "Filter by a Telegram user ID (numbers only)."));
    show();
    expect(await screen.findByText("Filter by a Telegram user ID (numbers only).")).toBeTruthy();
    expect(screen.getByRole("searchbox", { name: /Telegram user ID/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Show everyone's" })).toBeTruthy();
  });

  it("rows with a pending or running job say Deleting… and have no Delete button", async () => {
    serve({
      items: [row({ job_status: "pending" }), row({ id: "v-2", name: "Two", job_status: "running" }), row({ id: "v-3", name: "Three" })],
    });
    show();
    const table = await screen.findByRole("table");
    expect(within(table).getAllByText("Deleting…").length).toBe(2);
    expect(within(table).getAllByRole("button", { name: /^Delete/ }).length).toBe(1);
    expect(within(table).getByRole("button", { name: "Delete Three" })).toBeTruthy();
    expect(within(table).queryByRole("button", { name: "Delete Warm narrator" })).toBeNull();
  });

  it("a failed delete says so with the reason, and has no Delete button", async () => {
    serve({ items: [row({ job_status: "failed", job_error: "Cartesia said no (429)" })] });
    show();
    const table = await screen.findByRole("table");
    const badge = within(table).getByText("Delete failed");
    expect(badge.getAttribute("title")).toBe("Cartesia said no (429)");
    expect(within(table).getByText("Cartesia said no (429)")).toBeTruthy();
    expect(within(table).queryByRole("button", { name: /^Delete/ })).toBeNull();
  });

  it("polls every 4 s while any job is pending, and not otherwise", async () => {
    const observer = () => client.getQueryCache().findAll({ queryKey: ["voices"] })[0].observers[0];

    serve({ items: [row()], jobs: [job({ status: "pending" })] });
    show();
    await screen.findByRole("table");
    expect(observer().options.refetchInterval).toBe(4000);
    cleanup();

    serve({ items: [row({ job_status: "running" })], jobs: [] });
    show();
    await screen.findByRole("table");
    expect(observer().options.refetchInterval).toBe(4000);
    cleanup();

    serve({ items: [row()], jobs: [job({ status: "done" }), job({ id: 2, status: "failed", error: "x" })] });
    show();
    await screen.findByRole("table");
    expect(observer().options.refetchInterval).toBe(false);
  });

  it("really reads again after 4 s while busy, then stops once the job is done", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serve({ items: [row({ job_status: "pending" })], jobs: [job({ status: "pending" })] });
    show();
    await screen.findByRole("table");
    // The status pill polls /api/status on its own; only the voices list counts here.
    const reads = () => api.get.mock.calls.filter(([p]) => String(p).startsWith("/api/voices")).length;
    const before = reads();
    await act(() => vi.advanceTimersByTimeAsync(4100));
    expect(reads()).toBeGreaterThan(before);
    serve({ items: [], total: 0, jobs: [job({ status: "done" })] });
    await act(() => vi.advanceTimersByTimeAsync(4100));
    await screen.findByText("Nobody has made a voice or dictionary yet.");
    const settled = reads();
    await act(() => vi.advanceTimersByTimeAsync(12_000));
    expect(reads()).toBe(settled);
  });

  it("Delete is a danger confirm (a drag handle, no plain button) that posts the reason to the delete path", async () => {
    const user = userEvent.setup();
    serve();
    api.post.mockResolvedValue({ job: 5, already_requested: false, bot_online: true });
    show();
    const table = await screen.findByRole("table");
    await user.click(within(table).getByRole("button", { name: "Delete Warm narrator" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete Warm narrator" });
    expect(within(dialog).getByText(/deletes the voice from Cartesia for good/)).toBeTruthy();
    expect(within(dialog).getByRole("slider", { name: "Delete voice" })).toBeTruthy();
    expect(within(dialog).queryByRole("button", { name: "Delete voice" })).toBeNull();
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "  asked to remove  " } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/voices/voice/v-1/delete", { reason: "asked to remove" }));
    expect(await screen.findByText("Deleting now. It disappears from the list once Ellie is done.")).toBeTruthy();
  });

  it("names a dictionary as a dictionary, and falls back to the ID when it has no name", async () => {
    const user = userEvent.setup();
    serve({ items: [row({ kind: "dict", id: "d/1", name: "" })] });
    api.post.mockResolvedValue({ job: 6, already_requested: false, bot_online: true });
    show();
    await user.click(await screen.findByRole("button", { name: "Delete d/1" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete d/1" });
    expect(within(dialog).getByText(/deletes the dictionary from Cartesia for good/)).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "unused" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/voices/dict/d%2F1/delete", { reason: "unused" }));
  });

  it("says when the deletion was already requested, and when Ellie is offline", async () => {
    const user = userEvent.setup();
    serve();
    api.post.mockResolvedValueOnce({ job: 5, already_requested: true, bot_online: true });
    show();
    await user.click(await screen.findByRole("button", { name: "Delete Warm narrator" }));
    let dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "again" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm" }));
    expect(await screen.findByText("That deletion was already on its way.")).toBeTruthy();

    api.post.mockResolvedValueOnce({ job: 6, already_requested: false, bot_online: false });
    await user.click(await screen.findByRole("button", { name: "Delete Place names" }));
    dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "offline" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm" }));
    expect(await screen.findByText("Queued. Ellie is offline right now, so it will run as soon as Ellie is back.")).toBeTruthy();
  });

  it("reads the list again after a delete", async () => {
    const user = userEvent.setup();
    serve();
    api.post.mockResolvedValue({ job: 5, already_requested: false, bot_online: true });
    show();
    await user.click(await screen.findByRole("button", { name: "Delete Warm narrator" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "bye" } });
    const before = api.get.mock.calls.length;
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(api.get.mock.calls.length).toBeGreaterThan(before));
  });

  it("lists recent deletions with who asked, the status in words, and the error for a failed one", async () => {
    serve({
      jobs: [
        job({ id: 1, status: "pending", target: "v-a" }),
        job({ id: 2, status: "running", target: "v-b" }),
        job({ id: 3, status: "done", target: "v-c" }),
        job({ id: 4, status: "failed", target: "d-d", kind: "delete_dict", error: "Cartesia is down" }),
      ],
    });
    show();
    const feed = await screen.findByRole("list", { name: "Recent deletions" });
    expect(screen.getByText("Ellie does these within a few seconds")).toBeTruthy();
    for (const s of ["Waiting for Ellie", "Deleting", "Deleted", "Failed"]) expect(within(feed).getByText(s)).toBeTruthy();
    for (const t of ["v-a", "v-b", "v-c", "d-d"]) expect(within(feed).getByText(t)).toBeTruthy();
    expect(within(feed).getAllByText(/requested by admin 77, 1 h ago/).length).toBe(4);
    expect(within(feed).getByText(/^Dictionary requested by admin 77/)).toBeTruthy();
    expect(within(feed).getByText("Cartesia is down")).toBeTruthy();
  });

  it("shows no recent deletions section when there are none", async () => {
    serve();
    show();
    await screen.findByRole("table");
    expect(screen.queryByText("Recent deletions")).toBeNull();
  });

  it("shows Failed with a retry when there is no data, and an inline error when there is", async () => {
    api.get.mockRejectedValue(new ApiError(500, "The server is down."));
    show();
    expect(await screen.findByText("The server is down.")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
    cleanup();

    serve();
    show();
    await screen.findByRole("table");
    api.get.mockRejectedValue(new ApiError(500, "Lost the connection."));
    await act(() => client.refetchQueries({ queryKey: ["voices"] }));
    expect(await screen.findByText("Lost the connection.")).toBeTruthy();
    expect(screen.getByRole("table")).toBeTruthy();
  });

  describe("on a phone", () => {
    beforeEach(() => {
      shell = "mobile";
    });

    it("shows cards with every value, and a Delete button of at least 44 px", async () => {
      serve({ items: [row(), row({ id: "v-2", name: "Second", job_status: "pending" })] });
      show();
      const list = await screen.findByRole("list", { name: "Voices and dictionaries" });
      expect(within(list).queryByRole("table")).toBeNull();
      expect(within(list).getByText("Warm narrator")).toBeTruthy();
      expect(within(list).getAllByText("Made by").length).toBe(2);
      expect(within(list).getAllByText("Made").length).toBe(2);
      expect(within(list).getAllByText("Kind").length).toBe(2);
      expect(within(list).getByText("Deleting…")).toBeTruthy();
      const del = within(list).getByRole("button", { name: "Delete Warm narrator" });
      expect(del.className).toContain("h-11");
    });

    it("Delete opens a bottom sheet", async () => {
      const user = userEvent.setup();
      serve();
      show();
      await user.click(await screen.findByRole("button", { name: "Delete Warm narrator" }));
      const dialog = await screen.findByRole("dialog", { name: "Delete Warm narrator" });
      expect(within(dialog).getByRole("slider", { name: "Delete voice" })).toBeTruthy();
    });

    it("long names, Cartesia IDs and 13-digit owner IDs wrap or cut off, with the full text in a tooltip, and nothing scrolls sideways", async () => {
      const name = "Long name for one cloned voice that somebody typed late at night!!".slice(0, 60);
      const failed = "Cartesia answered with a very long explanation that goes on and on and on and on and on";
      serve({
        items: [row({ id: CARTESIA_ID, name, owner_id: 5_000_000_000_001, job_status: "failed", job_error: failed })],
        jobs: [job({ target: CARTESIA_ID, status: "failed", error: failed })],
      });
      show();
      const list = await screen.findByRole("list", { name: "Voices and dictionaries" });
      const nameEl = within(list).getByText(name);
      expect(nameEl.getAttribute("title")).toBe(name);
      expect(nameEl.className).toMatch(/wrap-anywhere|break-all|truncate/);
      const idEl = within(list).getByText(CARTESIA_ID);
      expect(idEl.getAttribute("title")).toBe(CARTESIA_ID);
      expect(idEl.className).toMatch(/wrap-anywhere|break-all|truncate/);
      const owner = within(list).getByRole("link", { name: "5000000000001" });
      expect(owner.getAttribute("title")).toBe("5000000000001");
      expect(owner.closest("dd")?.className).toContain("truncate");
      const feed = screen.getByRole("list", { name: "Recent deletions" });
      const target = within(feed).getByText(CARTESIA_ID);
      expect(target.getAttribute("title")).toBe(CARTESIA_ID);
      expect(target.className).toMatch(/wrap-anywhere|break-all|truncate/);
      expect(document.querySelector(".overflow-x-auto")).toBeNull();
    });
  });
});
