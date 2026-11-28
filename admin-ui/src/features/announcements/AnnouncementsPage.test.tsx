import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BroadcastRow } from "@/lib/types";

let shell: "desktop" | "mobile" = "desktop";
vi.mock("@/app/useShell", () => ({ useShell: () => shell }));

let inTelegram = false;
vi.mock("@/lib/telegram", async () => ({ ...(await vi.importActual<typeof import("@/lib/telegram")>("@/lib/telegram")), isTelegram: () => inTelegram }));

// Nothing here ever reaches the network: the API client is a mock, so no test can send a real
// announcement or a real Telegram message.
const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("@/lib/api", async () => ({ ...(await vi.importActual<typeof import("@/lib/api")>("@/lib/api")), get: api.get, post: api.post }));

import { ApiError } from "@/lib/api";
import { ToastProvider } from "@/components/Toast";
import { AnnouncementsPage } from "./AnnouncementsPage";

const hourAgo = () => new Date(Date.now() - 3_600_000).toISOString();

function row(extra: Partial<BroadcastRow> = {}): BroadcastRow {
  return {
    id: 1,
    text: "We added a new voice",
    audience: "everyone",
    created_by: 7,
    status: "done",
    total: 270,
    sent: 268,
    failed: 2,
    created_at: hourAgo(),
    started_at: hourAgo(),
    finished_at: hourAgo(),
    ...extra,
  };
}

interface Data {
  broadcasts: BroadcastRow[];
  audience: { everyone: number; active_30d: number };
}

function serve(extra: Partial<Data> = {}) {
  const data: Data = { broadcasts: [row()], audience: { everyone: 270, active_30d: 90 }, ...extra };
  api.get.mockImplementation(async (path: string) => {
    if (path === "/api/broadcasts") return data;
    if (path === "/api/status") return { bot: null, bot_online: false };
    throw new ApiError(404, "Not found");
  });
}

let client: QueryClient;
function show() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <AnnouncementsPage />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

const write = async (text: string) => {
  const box = await screen.findByLabelText("Message");
  fireEvent.change(box, { target: { value: text } });
};
const next = (name: RegExp | string) => screen.getByRole("button", { name });
const isDisabled = (el: HTMLElement) => (el as HTMLButtonElement).disabled;

// Write, then Test: leaves the page on the Test step with the text in place.
async function toTest(user: ReturnType<typeof userEvent.setup>, text = "Big news today") {
  await write(text);
  await user.click(next("Continue to test"));
  await screen.findByRole("button", { name: /Send a test to me/ });
}
// Sends the test (the mock says yes) and lands on the Send step.
async function toSend(user: ReturnType<typeof userEvent.setup>, text = "Big news today") {
  api.post.mockResolvedValueOnce({ sent: true });
  await toTest(user, text);
  await user.click(screen.getByRole("button", { name: /Send a test to me/ }));
  await waitFor(() => expect(isDisabled(next("Continue to send"))).toBe(false));
  await user.click(next("Continue to send"));
  await screen.findByRole("button", { name: /^Send to \d/ });
}

async function confirm(reason = "news") {
  const dialog = await screen.findByRole("dialog");
  fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: reason } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Confirm" }));
  return dialog;
}

beforeEach(() => {
  api.get.mockReset();
  api.post.mockReset();
  shell = "desktop";
  inTelegram = false;
  window.location.hash = "#/broadcasts";
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  delete window.Telegram;
});

describe("AnnouncementsPage: what the old page had", () => {
  it("lists past announcements with who, when, audience, delivered and failed counts, and the status in words", async () => {
    serve({
      broadcasts: [
        row({ id: 4, text: "Waiting one", status: "queued", total: 0, sent: 0, failed: 0 }),
        row({ id: 3, text: "Sent one", status: "done", audience: "active_30d", created_by: 9, total: 90, sent: 90, failed: 0 }),
        row({ id: 2, text: "Cancelled one", status: "cancelled", total: 270, sent: 40, failed: 1 }),
        row({ id: 1, text: "Everyone one", status: "done" }),
      ],
    });
    show();
    const list = await screen.findByRole("list", { name: "Sent announcements" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(4);
    expect(within(items[0]).getByText("Waiting for Ellie")).toBeTruthy();
    expect(within(items[1]).getByText("Sent")).toBeTruthy();
    expect(within(items[1]).getByText(/Active in 30 days, by admin 9,/)).toBeTruthy();
    expect(within(items[1]).getByText(/90 of 90 delivered\./)).toBeTruthy();
    expect(within(items[2]).getByText("Cancelled")).toBeTruthy();
    expect(within(items[2]).getByText(/40 of 270 delivered, 1 couldn't be reached\./)).toBeTruthy();
    expect(within(items[3]).getByText(/Everyone, by admin 7,/)).toBeTruthy();
    expect(within(items[3]).getByText("1 h ago")).toBeTruthy();
    expect(within(items[3]).getByText(/268 of 270 delivered, 2 couldn't be reached\./)).toBeTruthy();
    // A waiting announcement has no counts yet, and the exact time is one hover or tap away.
    expect(within(items[0]).queryByText(/delivered/)).toBeNull();
    expect(within(items[3]).getByText("1 h ago").closest("time")!.getAttribute("title")).toBeTruthy();
    expect(screen.getByText("Ellie sends about 10 a second")).toBeTruthy();
  });

  it("says when there are none, and keeps the old headings and the opt-out note", async () => {
    serve({ broadcasts: [] });
    show();
    expect(await screen.findByText("No announcements yet.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "New announcement" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Sent announcements" })).toBeTruthy();
    expect(screen.getByText(/Every message has a “Stop these messages” button/)).toBeTruthy();
  });

  it("offers both audiences with their sizes, and a preview with the opt-out button", async () => {
    serve();
    show();
    const everyone = await screen.findByRole("radio", { name: /Everyone who uses Ellie's private chat/ });
    expect(screen.getByText("(270)")).toBeTruthy();
    expect(screen.getByRole("radio", { name: /Only people active in the last 30 days/ })).toBeTruthy();
    expect(screen.getByText("(90)")).toBeTruthy();
    expect((everyone as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByText("Stop these messages")).toBeNull();
    await write("Hello there");
    const bubble = screen.getByText("📣 Hello there").parentElement!;
    expect(within(bubble).getByText("🔕 Stop these messages")).toBeTruthy();
  });

  it("reads the list through the old endpoint", async () => {
    serve();
    show();
    await screen.findByRole("list", { name: "Sent announcements" });
    expect(api.get).toHaveBeenCalledWith("/api/broadcasts");
  });
});

describe("AnnouncementsPage: the composer's three steps", () => {
  it("shows Write, Test and Send as steps, starting on Write with the next step blocked until there is text", async () => {
    serve();
    show();
    await screen.findByLabelText("Message");
    const steps = screen.getByRole("list", { name: "Progress" });
    expect(within(steps).getByText("Write")).toBeTruthy();
    expect(within(steps).getByText("Test")).toBeTruthy();
    expect(within(steps).getByText("Send")).toBeTruthy();
    expect(within(steps).getAllByRole("listitem")[0].getAttribute("aria-current")).toBe("step");
    expect(isDisabled(next("Continue to test"))).toBe(true);
    await write("   ");
    expect(isDisabled(next("Continue to test"))).toBe(true);
    await write("Real words");
    expect(isDisabled(next("Continue to test"))).toBe(false);
  });

  it("Send stays out of reach until a test was sent for the current text", async () => {
    const user = userEvent.setup();
    serve();
    show();
    await toTest(user);
    // No test yet: the way on is blocked, and it says why.
    expect(isDisabled(next("Continue to send"))).toBe(true);
    expect(screen.queryByRole("button", { name: /^Send to \d/ })).toBeNull();

    api.post.mockResolvedValueOnce({ sent: true });
    await user.click(screen.getByRole("button", { name: /Send a test to me/ }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/broadcasts/test", { text: "Big news today" }));
    expect(await screen.findByText("Sent to you in Telegram. Check how it looks before sending it to everyone.")).toBeTruthy();
    expect(isDisabled(next("Continue to send"))).toBe(false);
    await user.click(next("Continue to send"));
    const send = await screen.findByRole("button", { name: "Send to 270 people" });
    expect(isDisabled(send)).toBe(false);
  });

  it("editing the text after a test invalidates the test", async () => {
    const user = userEvent.setup();
    serve();
    show();
    await toSend(user);
    // Back to Write through the finished step, change one letter, and walk on again.
    await user.click(screen.getByRole("button", { name: /^Write/ }));
    await write("Big news today!");
    await user.click(next("Continue to test"));
    await screen.findByRole("button", { name: /Send a test to me/ });
    expect(screen.queryByText(/Sent to you in Telegram/)).toBeNull();
    expect(isDisabled(next("Continue to send"))).toBe(true);
    expect(screen.queryByRole("button", { name: /^Send to \d/ })).toBeNull();

    // Putting the text back is not a test of the new text: the test was for exactly that text.
    api.post.mockResolvedValueOnce({ sent: true });
    await user.click(screen.getByRole("button", { name: /Send a test to me/ }));
    await waitFor(() => expect(api.post).toHaveBeenLastCalledWith("/api/broadcasts/test", { text: "Big news today!" }));
    await waitFor(() => expect(isDisabled(next("Continue to send"))).toBe(false));
  });

  it("a test that fails shows the server's message and does not unlock Send", async () => {
    const user = userEvent.setup();
    serve();
    show();
    await toTest(user);
    api.post.mockRejectedValueOnce(new ApiError(502, "Couldn't send the test. Start a chat with Ellie first."));
    await user.click(screen.getByRole("button", { name: /Send a test to me/ }));
    const message = await screen.findByText("Couldn't send the test. Start a chat with Ellie first.");
    expect(message.closest("[role=alert]")).toBeTruthy();
    expect(isDisabled(next("Continue to send"))).toBe(true);
  });

  it("can go back from Send to Test and Write, keeping the text", async () => {
    const user = userEvent.setup();
    serve();
    show();
    await toSend(user);
    await user.click(screen.getByRole("button", { name: "Back" }));
    // The same text was already tested, so the Test step says so and offers a resend.
    await screen.findByRole("button", { name: "Send test again" });
    expect(isDisabled(next("Continue to send"))).toBe(false);
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(((await screen.findByLabelText("Message")) as HTMLTextAreaElement).value).toBe("Big news today");
  });
});

describe("AnnouncementsPage: length, counted the way the server counts", () => {
  it("allows exactly 3500 characters and blocks 3501", async () => {
    serve();
    show();
    await write("a".repeat(3500));
    expect(screen.getByText("3,500 of 3,500 characters")).toBeTruthy();
    expect(isDisabled(next("Continue to test"))).toBe(false);
    await write("a".repeat(3501));
    expect(screen.getByText("3,501 of 3,500 characters")).toBeTruthy();
    expect(screen.getByText("1 character over the limit. Shorten it to go on.")).toBeTruthy();
    expect(isDisabled(next("Continue to test"))).toBe(true);
    await write("a".repeat(3510));
    expect(screen.getByText("10 characters over the limit. Shorten it to go on.")).toBeTruthy();
  });

  it("counts an emoji as one character, like the server's rune count, not as two UTF-16 units", async () => {
    serve();
    show();
    // 3,500 emoji is 7,000 UTF-16 units, but 3,500 code points: allowed.
    await write("📣".repeat(3500));
    expect(screen.getByText("3,500 of 3,500 characters")).toBeTruthy();
    expect(isDisabled(next("Continue to test"))).toBe(false);
    await write("📣".repeat(3501));
    expect(screen.getByText("3,501 of 3,500 characters")).toBeTruthy();
    expect(isDisabled(next("Continue to test"))).toBe(true);
  });

  it("counts a joined emoji by its code points, as Go does", async () => {
    serve();
    show();
    const family = "👨‍👩‍👧"; // 5 code points joined, one glyph
    expect([...family]).toHaveLength(5);
    await write(family.repeat(700));
    expect(screen.getByText("3,500 of 3,500 characters")).toBeTruthy();
    expect(isDisabled(next("Continue to test"))).toBe(false);
    await write(family.repeat(701));
    expect(screen.getByText("3,505 of 3,500 characters")).toBeTruthy();
    expect(isDisabled(next("Continue to test"))).toBe(true);
  });
});

describe("AnnouncementsPage: sending", () => {
  it("Send is a danger confirm (a drag handle) that posts the reason, text and audience, then tells the admin and starts over", async () => {
    const user = userEvent.setup();
    serve();
    api.post.mockImplementation(async (path: string) => (path === "/api/broadcasts" ? { id: 12, recipients: 90 } : { sent: true }));
    show();
    await write("Big news today");
    await user.click(screen.getByRole("radio", { name: /Only people active in the last 30 days/ }));
    await user.click(next("Continue to test"));
    await user.click(await screen.findByRole("button", { name: /Send a test to me/ }));
    await waitFor(() => expect(isDisabled(next("Continue to send"))).toBe(false));
    await user.click(next("Continue to send"));
    await user.click(await screen.findByRole("button", { name: "Send to 90 people" }));
    const dialog = await screen.findByRole("dialog", { name: "Send announcement" });
    expect(within(dialog).getByText(/can't be unsent/)).toBeTruthy();
    expect(within(dialog).getByText(/about 1 min/)).toBeTruthy();
    expect(within(dialog).getByText(/You can cancel it while it's going out\./)).toBeTruthy();
    expect(within(dialog).getByRole("slider", { name: "Send to 90 people" })).toBeTruthy();
    expect(within(dialog).queryByRole("button", { name: "Send to 90 people" })).toBeNull();
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "  release note  " } });
    const before = api.get.mock.calls.length;
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm" }));
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("/api/broadcasts", { text: "Big news today", audience: "active_30d", reason: "release note" }),
    );
    expect(await screen.findByText("Sending to 90 people. Progress shows below.")).toBeTruthy();
    // The list is read again, and the composer is empty and back on Write.
    await waitFor(() => expect(api.get.mock.calls.length).toBeGreaterThan(before));
    expect(((await screen.findByLabelText("Message")) as HTMLTextAreaElement).value).toBe("");
    expect(isDisabled(next("Continue to test"))).toBe(true);
  });

  it("names one person in the singular", async () => {
    const user = userEvent.setup();
    serve({ audience: { everyone: 1, active_30d: 0 } });
    show();
    await toSend(user);
    expect(screen.getByRole("button", { name: "Send to 1 person" })).toBeTruthy();
  });

  it("shows the server's message when another announcement is still going out (409), and keeps the dialog", async () => {
    const user = userEvent.setup();
    serve();
    show();
    await toSend(user);
    await user.click(screen.getByRole("button", { name: "Send to 270 people" }));
    api.post.mockRejectedValueOnce(new ApiError(409, "Another announcement is still going out. Wait for it, or cancel it first."));
    const dialog = await confirm();
    expect((await within(dialog).findByRole("alert")).textContent).toContain("Another announcement is still going out. Wait for it, or cancel it first.");
    // The text is still there for another try.
    expect(screen.getByRole("dialog", { name: "Send announcement" })).toBeTruthy();
  });

  it("reads the list again when the send dialog closes, so a 409's cause shows up", async () => {
    const user = userEvent.setup();
    serve();
    show();
    await toSend(user);
    await user.click(screen.getByRole("button", { name: "Send to 270 people" }));
    const dialog = await screen.findByRole("dialog");
    const before = api.get.mock.calls.length;
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(api.get.mock.calls.length).toBeGreaterThan(before));
  });

  it("blocks Send while another announcement is open, and says why in words", async () => {
    const user = userEvent.setup();
    serve({ broadcasts: [row({ id: 5, status: "sending", total: 270, sent: 10, failed: 0 })] });
    show();
    await toSend(user);
    expect(isDisabled(screen.getByRole("button", { name: "Send to 270 people" }))).toBe(true);
    expect(screen.getByText("Another announcement is still going out. Wait for it, or cancel it first.")).toBeTruthy();
  });

  it("blocks Send when nobody is in the audience", async () => {
    const user = userEvent.setup();
    serve({ audience: { everyone: 0, active_30d: 0 } });
    show();
    await toSend(user);
    expect(isDisabled(screen.getByRole("button", { name: "Send to 0 people" }))).toBe(true);
    expect(screen.getByText("Nobody is in this audience yet.")).toBeTruthy();
  });
});

describe("AnnouncementsPage: progress and cancel", () => {
  it("shows a sending announcement's progress and a Cancel button; only open ones have Cancel", async () => {
    serve({
      broadcasts: [
        row({ id: 3, text: "Going out now", status: "sending", total: 200, sent: 90, failed: 10 }),
        row({ id: 2, text: "Next in line", status: "queued", total: 0, sent: 0, failed: 0 }),
        row({ id: 1, text: "Old", status: "done" }),
      ],
    });
    show();
    const bar = await screen.findByRole("progressbar", { name: "Going out now: 100 of 200 done" });
    expect(bar.getAttribute("aria-valuenow")).toBe("100");
    expect(bar.getAttribute("aria-valuemax")).toBe("200");
    expect(screen.getByText(/90 of 200 delivered, 10 couldn't be reached\./)).toBeTruthy();
    expect(screen.getAllByRole("progressbar")).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: /^Cancel announcement/ })).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Cancel announcement: Going out now" })).toBeTruthy();
  });

  it("Cancel is a danger confirm that posts the reason to the cancel path, then says so", async () => {
    const user = userEvent.setup();
    serve({ broadcasts: [row({ id: 3, text: "Going out now", status: "sending", total: 200, sent: 90, failed: 10 })] });
    api.post.mockResolvedValue({ cancelled: true });
    show();
    await user.click(await screen.findByRole("button", { name: "Cancel announcement: Going out now" }));
    const dialog = await screen.findByRole("dialog", { name: "Cancel announcement" });
    expect(within(dialog).getByText("Ellie stops within a few seconds. 90 people already got it.")).toBeTruthy();
    expect(within(dialog).getByRole("slider", { name: "Stop sending" })).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "typo" } });
    const before = api.get.mock.calls.length;
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/broadcasts/3/cancel", { reason: "typo" }));
    expect(await screen.findByText("Cancelled. Nobody else will get it.")).toBeTruthy();
    await waitFor(() => expect(api.get.mock.calls.length).toBeGreaterThan(before));
  });

  it("shows the server's message when it had already finished (409), and reads the list again when the dialog closes", async () => {
    const user = userEvent.setup();
    serve({ broadcasts: [row({ id: 3, text: "Going out now", status: "sending", total: 200, sent: 90, failed: 10 })] });
    api.post.mockRejectedValue(new ApiError(409, "That announcement has already finished."));
    show();
    await user.click(await screen.findByRole("button", { name: "Cancel announcement: Going out now" }));
    const dialog = await confirm("too late");
    expect((await within(dialog).findByRole("alert")).textContent).toContain("That announcement has already finished.");
    const before = api.get.mock.calls.length;
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(api.get.mock.calls.length).toBeGreaterThan(before));
  });
});

describe("AnnouncementsPage: polling", () => {
  it("polls every 4 s while an announcement is queued or sending, and not otherwise", async () => {
    const observer = () => client.getQueryCache().findAll({ queryKey: ["announcements"] })[0].observers[0];
    const interval = () => {
      const f = observer().options.refetchInterval;
      return typeof f === "function" ? f(client.getQueryCache().findAll({ queryKey: ["announcements"] })[0] as never) : f;
    };

    serve({ broadcasts: [row({ id: 2, status: "sending", total: 10, sent: 1, failed: 0 })] });
    show();
    await screen.findByRole("progressbar");
    expect(interval()).toBe(4000);
    cleanup();

    serve({ broadcasts: [row({ id: 2, status: "queued", total: 0, sent: 0, failed: 0 })] });
    show();
    await screen.findByText("Waiting for Ellie");
    expect(interval()).toBe(4000);
    cleanup();

    serve({ broadcasts: [row({ status: "done" }), row({ id: 2, status: "cancelled" })] });
    show();
    await screen.findByText("Cancelled");
    expect(interval()).toBe(false);
  });

  it("really reads again after 4 s while one is going out, then stops once it is done", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serve({ broadcasts: [row({ id: 2, status: "sending", total: 100, sent: 10, failed: 0 })] });
    show();
    await screen.findByRole("progressbar");
    const reads = () => api.get.mock.calls.filter(([p]) => p === "/api/broadcasts").length;
    const before = reads();
    await act(() => vi.advanceTimersByTimeAsync(4100));
    expect(reads()).toBeGreaterThan(before);
    serve({ broadcasts: [row({ id: 2, status: "done", total: 100, sent: 100, failed: 0 })] });
    await act(() => vi.advanceTimersByTimeAsync(4100));
    await screen.findByText("Sent");
    expect(screen.queryByRole("progressbar")).toBeNull();
    const settled = reads();
    await act(() => vi.advanceTimersByTimeAsync(12_000));
    expect(reads()).toBe(settled);
  });
});

describe("AnnouncementsPage: when the read fails", () => {
  it("shows a full-page error with Try again when there is no data", async () => {
    api.get.mockImplementation(async (path: string) => {
      if (path === "/api/status") return { bot: null, bot_online: false };
      throw new ApiError(500, "The panel couldn't read announcements.");
    });
    show();
    expect(await screen.findByText("The panel couldn't read announcements.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
    expect(screen.queryByLabelText("Message")).toBeNull();
  });

  it("keeps the data and shows the error inline when a later read fails", async () => {
    serve();
    show();
    await screen.findByText("We added a new voice");
    api.get.mockImplementation(async (path: string) => {
      if (path === "/api/status") return { bot: null, bot_online: false };
      throw new ApiError(500, "Lost the panel for a moment.");
    });
    await act(() => client.invalidateQueries({ queryKey: ["announcements"] }));
    expect(await screen.findByText("Lost the panel for a moment.")).toBeTruthy();
    expect(screen.getByText("We added a new voice")).toBeTruthy();
    expect(screen.getByLabelText("Message")).toBeTruthy();
  });
});

describe("AnnouncementsPage: long content", () => {
  const long = `${"Long announcement text with words. ".repeat(100)}https://example.com/${"very-long-path-segment-".repeat(40)}`.slice(0, 3500);

  it("clamps a 3,500-character announcement in the list, wraps it, and offers the full text", async () => {
    const user = userEvent.setup();
    expect(long).toHaveLength(3500);
    serve({ broadcasts: [row({ id: 1, text: long })] });
    const { container } = show();
    const item = (await screen.findByRole("list", { name: "Sent announcements" })).querySelector("li")!;
    const body = item.querySelector("[data-announcement-text]")!;
    expect(body.className).toMatch(/line-clamp-3/);
    expect(body.className).toMatch(/wrap-anywhere/);
    expect(body.className).not.toMatch(/overflow-x-auto|whitespace-nowrap/);
    expect(body.textContent).toBe(long);
    expect(container.innerHTML).not.toMatch(/overflow-x-auto/);

    const toggle = within(item).getByRole("button", { name: "Show full text" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    await user.click(toggle);
    expect(within(item).getByRole("button", { name: "Show less" }).getAttribute("aria-expanded")).toBe("true");
    expect(item.querySelector("[data-announcement-text]")!.className).not.toMatch(/line-clamp/);
    expect(item.querySelector("[data-announcement-text]")!.className).toMatch(/wrap-anywhere/);
  });

  it("a short announcement has no toggle", async () => {
    serve();
    show();
    await screen.findByText("We added a new voice");
    expect(screen.queryByRole("button", { name: "Show full text" })).toBeNull();
  });

  it("wraps long words in the preview and the textarea area too, with no sideways scroll", async () => {
    serve();
    const { container } = show();
    await write(long);
    const bubble = screen.getByText(/^📣 Long announcement/);
    expect(bubble.className).toMatch(/wrap-anywhere/);
    expect(bubble.className).toMatch(/whitespace-pre-wrap/);
    expect(container.innerHTML).not.toMatch(/overflow-x-auto/);
  });

  it("on the phone, a long announcement is a clamped card with its Cancel button 44 px tall", async () => {
    shell = "mobile";
    serve({ broadcasts: [row({ id: 3, text: long, status: "sending", total: 100, sent: 5, failed: 0 })] });
    show();
    const cancel = await screen.findByRole("button", { name: /^Cancel announcement/ });
    expect(cancel.className).toMatch(/min-h-11|h-11/);
    const item = cancel.closest("li")!;
    expect(item.querySelector("[data-announcement-text]")!.className).toMatch(/line-clamp-3/);
    expect(item.className).toMatch(/flex-col|space-y|gap/);
    expect(within(item).getByRole("button", { name: "Show full text" }).className).toMatch(/min-h-11|h-11/);
  });
});

// A stand-in for Telegram's MainButton that remembers what it is showing.
function fakeMainButton() {
  const state = { text: "", visible: false, enabled: true, handler: null as null | (() => void), shown: 0 };
  const main = {
    setText: (t: string) => void (state.text = t),
    enable: () => void (state.enabled = true),
    disable: () => void (state.enabled = false),
    show: () => void ((state.visible = true), state.shown++),
    hide: () => void (state.visible = false),
    onClick: (fn: () => void) => void (state.handler = fn),
    offClick: (fn: () => void) => void (state.handler === fn && (state.handler = null)),
  };
  window.Telegram = { WebApp: { MainButton: main, BackButton: { show() {}, hide() {}, onClick() {}, offClick() {} }, HapticFeedback: { notificationOccurred() {}, impactOccurred() {} } } as never };
  return { state, press: () => act(() => void state.handler?.()) };
}

describe("AnnouncementsPage: inside Telegram", () => {
  beforeEach(() => {
    inTelegram = true;
    shell = "mobile";
  });

  it("shows each step's action on the MainButton, and leaves the in-page primary button out so the two don't double up", async () => {
    const tg = fakeMainButton();
    serve();
    show();
    await screen.findByLabelText("Message");
    // Write, with nothing written: the button is there but can't be pressed.
    await waitFor(() => expect(tg.state.visible).toBe(true));
    expect(tg.state.text).toBe("Continue to test");
    expect(tg.state.enabled).toBe(false);
    expect(screen.queryByRole("button", { name: "Continue to test" })).toBeNull();

    await write("Big news today");
    await waitFor(() => expect(tg.state.enabled).toBe(true));
    await tg.press();
    // Test: it sends the test.
    await waitFor(() => expect(tg.state.text).toBe("Send a test to me"));
    expect(tg.state.enabled).toBe(true);
    expect(screen.queryByRole("button", { name: /Send a test to me/ })).toBeNull();
    api.post.mockResolvedValueOnce({ sent: true });
    await tg.press();
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/broadcasts/test", { text: "Big news today" }));
    await waitFor(() => expect(tg.state.text).toBe("Continue to send"));
    await tg.press();
    // Send: it names the people.
    await waitFor(() => expect(tg.state.text).toBe("Send to 270 people"));
    expect(tg.state.enabled).toBe(true);
  });

  it("hides the MainButton while the confirm sheet is open, and brings it back when the sheet closes", async () => {
    const user = userEvent.setup();
    const tg = fakeMainButton();
    serve();
    show();
    await write("Big news today");
    await waitFor(() => expect(tg.state.enabled).toBe(true));
    await tg.press();
    api.post.mockResolvedValueOnce({ sent: true });
    await waitFor(() => expect(tg.state.text).toBe("Send a test to me"));
    await tg.press();
    await waitFor(() => expect(tg.state.text).toBe("Continue to send"));
    await tg.press();
    await waitFor(() => expect(tg.state.text).toBe("Send to 270 people"));
    expect(tg.state.visible).toBe(true);

    await tg.press(); // opens the sheet
    const sheet = await screen.findByRole("dialog", { name: "Send announcement" });
    await waitFor(() => expect(tg.state.visible).toBe(false));
    expect(tg.state.handler).toBeNull();

    await user.click(within(sheet).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(tg.state.visible).toBe(true));
    expect(tg.state.text).toBe("Send to 270 people");
  });

  it("has no Send action while another announcement is open", async () => {
    const tg = fakeMainButton();
    serve({ broadcasts: [row({ id: 5, status: "sending", total: 270, sent: 10, failed: 0 })] });
    show();
    await write("Big news today");
    await waitFor(() => expect(tg.state.enabled).toBe(true));
    await tg.press();
    api.post.mockResolvedValueOnce({ sent: true });
    await waitFor(() => expect(tg.state.text).toBe("Send a test to me"));
    await tg.press();
    await waitFor(() => expect(tg.state.text).toBe("Continue to send"));
    await tg.press();
    await screen.findByText("Another announcement is still going out. Wait for it, or cancel it first.");
    await waitFor(() => expect(tg.state.visible).toBe(false));
  });

  it("never touches the MainButton outside Telegram", async () => {
    inTelegram = false;
    shell = "desktop";
    const tg = fakeMainButton();
    serve();
    show();
    await write("Big news today");
    expect(tg.state.shown).toBe(0);
    expect(screen.getByRole("button", { name: "Continue to test" })).toBeTruthy();
  });
});
