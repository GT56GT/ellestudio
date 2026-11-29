import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuditEntry } from "@/lib/types";

let shell: "desktop" | "mobile" = "desktop";
vi.mock("@/app/useShell", () => ({ useShell: () => shell }));

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("@/lib/api", async () => ({ ...(await vi.importActual<typeof import("@/lib/api")>("@/lib/api")), get: api.get, post: api.post }));

import { ApiError } from "@/lib/api";
import { AuditPage } from "./AuditPage";

const UUID = "9f1c2b3a-4d5e-6f70-8192-a3b4c5d6e7f8";

function entry(id: number, action: string, extra: Partial<AuditEntry> = {}): AuditEntry {
  return { id, at: "2026-11-01T10:00:00Z", admin_id: 42, action, target: "", detail: {}, ip: "", ...extra };
}

// The server filters; this fake does the same, newest first, 2 to a page.
const PAGE = 2;
function serve(all: AuditEntry[]) {
  api.get.mockImplementation(async (path: string) => {
    const q = new URLSearchParams(path.split("?")[1]);
    const before = Number(q.get("before") ?? 0);
    const action = q.get("action") ?? "";
    const rows = all.filter((e) => (!before || e.id < before) && (!action || e.action === action)).slice(0, PAGE);
    return { entries: rows, page_size: PAGE };
  });
}

// The status pill in the page header asks for /api/status too; only the audit calls matter here.
const urls = () => api.get.mock.calls.map(([p]) => String(p)).filter((p) => p.startsWith("/api/audit"));
const lastQuery = () => new URLSearchParams(urls()[urls().length - 1].split("?")[1]);

let client: QueryClient;
function show() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AuditPage />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  api.get.mockReset();
  api.post.mockReset();
  shell = "desktop";
  window.location.hash = "#/audit";
});
afterEach(cleanup);

describe("AuditPage", () => {
  it("lists each action as a sentence with its reason, address and device", async () => {
    serve([
      entry(3, "user_banned", { target: "user:7", ip: "203.0.113.9", detail: { days: 3, reason: "Spam in three groups", user_agent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/120.0 Safari/537.36" } }),
      entry(2, "logout", { detail: null }),
    ]);
    show();
    expect(await screen.findByText("Admin 42 banned user 7 for 3 days")).toBeTruthy();
    expect(screen.getByText("Reason: Spam in three groups")).toBeTruthy();
    expect(screen.getByText(/From 203\.0\.113\.9/)).toBeTruthy();
    expect(screen.getByText(/Chrome on macOS/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open user 7" }).getAttribute("href")).toBe("#/users/7");
    // A null detail is an ordinary row, not a crash.
    expect(screen.getByText("Admin 42 signed out")).toBeTruthy();
    expect(screen.getAllByRole("time")).toHaveLength(2);
  });

  it("shows the reason given for signing a device out, like any other entry", async () => {
    serve([
      entry(3, "sessions_revoked", { detail: { count: 2, reason: "Lost my laptop" } }),
      entry(2, "session_revoked", { target: "bbbbbbbbbbbbbbbb", detail: { reason: "Not mine" } }),
    ]);
    show();
    expect(await screen.findByText("Admin 42 signed out 2 other devices")).toBeTruthy();
    expect(screen.getByText("Reason: Lost my laptop")).toBeTruthy();
    expect(screen.getByText("Admin 42 signed out a device")).toBeTruthy();
    expect(screen.getByText("Reason: Not mine")).toBeTruthy();
  });

  it("asks for the newest entries first, with no filter and no cursor", async () => {
    serve([entry(1, "login")]);
    show();
    await screen.findByText("Admin 42 signed in");
    expect(urls()).toEqual(["/api/audit"]);
  });

  it("says so when there is nothing yet", async () => {
    serve([]);
    show();
    expect(await screen.findByText(/No admin actions yet/)).toBeTruthy();
  });

  it("pages with Show older, appending below and sending the oldest id", async () => {
    serve([entry(4, "login"), entry(3, "logout"), entry(2, "voice_paused")]);
    const user = userEvent.setup();
    show();
    await screen.findByText("Admin 42 signed out");
    await user.click(screen.getByRole("button", { name: "Show older" }));
    expect(await screen.findByText("Admin 42 paused voice work")).toBeTruthy();
    expect(lastQuery().get("before")).toBe("3");
    expect(screen.getByText("Admin 42 signed in")).toBeTruthy(); // the first page is still there
    // The server returned fewer than a full page, so there is no more.
    await waitFor(() => expect(screen.queryByRole("button", { name: "Show older" })).toBeNull());
  });

  describe("action filter", () => {
    const all = [entry(5, "user_banned", { target: "user:7" }), entry(4, "login"), entry(3, "user_banned", { target: "user:8" }), entry(2, "logout")];

    it("offers every action kind plus All, defaulting to All", async () => {
      serve(all);
      const user = userEvent.setup();
      show();
      await screen.findByText("Admin 42 signed in");
      const trigger = screen.getByRole("button", { name: /Action/ });
      expect(trigger.textContent).toContain("All actions");
      await user.click(trigger);
      const names = within(screen.getByRole("listbox")).getAllByRole("option").map((o) => o.textContent);
      expect(names[0]).toBe("All actions");
      expect(names).toEqual(expect.arrayContaining(["Signed in", "User banned", "Limits changed", "Deletion requested", "Other devices signed out"]));
      expect(names).toHaveLength(19);
    });

    it("puts the choice in the route hash and asks the server for just that kind", async () => {
      serve(all);
      const user = userEvent.setup();
      show();
      await screen.findByText("Admin 42 signed in");
      await user.click(screen.getByRole("button", { name: /Action/ }));
      await user.click(screen.getByRole("option", { name: "User banned" }));
      await waitFor(() => expect(window.location.hash).toBe("#/audit?action=user_banned"));
      await screen.findByText("Admin 42 banned user 7 until lifted");
      expect(lastQuery().get("action")).toBe("user_banned");
      expect(screen.queryByText("Admin 42 signed in")).toBeNull();
      // Choosing All drops it again.
      await user.click(screen.getByRole("button", { name: /Action/ }));
      await user.click(screen.getByRole("option", { name: "All actions" }));
      await waitFor(() => expect(window.location.hash).toBe("#/audit"));
    });

    it("reads the filter from the hash, so a link or a reload shows the same list", async () => {
      window.location.hash = "#/audit?action=user_banned";
      serve(all);
      show();
      await screen.findAllByText(/banned user/);
      expect(urls()).toEqual(["/api/audit?action=user_banned"]);
      expect(screen.getByRole("button", { name: /Action/ }).textContent).toContain("User banned");
      expect(screen.queryByText("Admin 42 signed in")).toBeNull();
    });

    it("keeps the filter when paging", async () => {
      window.location.hash = "#/audit?action=user_banned";
      const bans = [entry(9, "user_banned"), entry(8, "user_banned"), entry(7, "user_banned")];
      serve(bans);
      const user = userEvent.setup();
      show();
      await screen.findAllByText(/banned/);
      await user.click(screen.getByRole("button", { name: "Show older" }));
      await waitFor(() => expect(lastQuery().get("before")).toBe("8"));
      expect(lastQuery().get("action")).toBe("user_banned");
    });

    it("treats a malformed action in the link as no filter instead of an error", async () => {
      window.location.hash = "#/audit?action=%3Cscript%3E";
      serve(all);
      show();
      await screen.findByText("Admin 42 signed in");
      expect(urls()).toEqual(["/api/audit"]);
    });

    it("keeps a kind the filter doesn't list selectable, so a link from a newer server still reads right", async () => {
      window.location.hash = "#/audit?action=brand_new_kind";
      serve([entry(1, "brand_new_kind", { target: "x:1" })]);
      show();
      await screen.findByText("Admin 42: brand_new_kind x:1");
      expect(screen.getByRole("button", { name: /Action/ }).textContent).toContain("brand_new_kind");
    });

    it("names the filter when it matches nothing", async () => {
      window.location.hash = "#/audit?action=limits_changed";
      serve(all);
      show();
      expect(await screen.findByText(/No “Limits changed” actions/)).toBeTruthy();
    });

    it("does not leave the old list on screen while the new one loads or when it fails", async () => {
      serve(all);
      const user = userEvent.setup();
      show();
      await screen.findByText("Admin 42 signed in");
      // The next request never answers, then fails.
      let fail!: (e: Error) => void;
      api.get.mockImplementation(() => new Promise((_, reject) => (fail = reject)));
      await user.click(screen.getByRole("button", { name: /Action/ }));
      await user.click(screen.getByRole("option", { name: "Signed out" }));
      await screen.findByRole("status"); // loading
      expect(screen.queryByText("Admin 42 signed in")).toBeNull();
      expect(screen.queryByText(/banned user/)).toBeNull();
      fail(new ApiError(500, "The audit log is down."));
      expect(await screen.findByText("The audit log is down.")).toBeTruthy();
      expect(screen.queryByText("Admin 42 signed in")).toBeNull();
      expect(screen.queryByText(/banned user/)).toBeNull();
      expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
    });

    it("goes back to a kind it already loaded without a flash of the other kind", async () => {
      serve(all);
      const user = userEvent.setup();
      show();
      await screen.findByText("Admin 42 signed in");
      await user.click(screen.getByRole("button", { name: /Action/ }));
      await user.click(screen.getByRole("option", { name: "Signed out" }));
      await screen.findByText("Admin 42 signed out");
      expect(screen.queryByText("Admin 42 signed in")).toBeNull();
    });
  });

  it("shows the first load failing with a way to retry", async () => {
    api.get.mockImplementation(async () => {
      throw new ApiError(500, "Something broke.");
    });
    const user = userEvent.setup();
    show();
    expect(await screen.findByText("Something broke.")).toBeTruthy();
    serve([entry(1, "login")]);
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Admin 42 signed in")).toBeTruthy();
  });

  it("keeps the list and says so inline when Show older fails", async () => {
    serve([entry(4, "login"), entry(3, "logout"), entry(2, "voice_paused")]);
    const user = userEvent.setup();
    show();
    await screen.findByText("Admin 42 signed out");
    api.get.mockRejectedValue(new ApiError(500, "Couldn't load older entries."));
    await user.click(screen.getByRole("button", { name: "Show older" }));
    expect(await screen.findByText("Couldn't load older entries.")).toBeTruthy();
    expect(screen.getByText("Admin 42 signed in")).toBeTruthy();
    expect(screen.getByText("Admin 42 signed out")).toBeTruthy();
  });

  describe("before and after", () => {
    it("shows the change as a diff for entries that have both, and only those", async () => {
      serve([
        entry(2, "limits_changed", { target: "limits", detail: { before: { user_chars: 5000, user_creations: 3 }, after: { user_chars: 6000, user_creations: 3 }, reason: "Busy week" } }),
        entry(1, "allowance_reset", { target: "user:7", detail: { before: 120, reason: "Asked nicely" } }),
      ]);
      const user = userEvent.setup();
      show();
      await screen.findByText("Admin 42 changed Ellie's limits");
      expect(screen.getAllByRole("button", { name: /changes/ })).toHaveLength(1);
      expect(screen.queryByText("user_chars: 6000")).toBeNull(); // closed until asked
      await user.click(screen.getByRole("button", { name: /Show changes/ }));
      const removed = screen.getByText("user_chars: 5000").closest("li")!;
      const added = screen.getByText("user_chars: 6000").closest("li")!;
      expect(removed.textContent).toContain("Removed");
      expect(added.textContent).toContain("Added");
      expect(screen.queryByText("user_creations: 3")).toBeNull(); // unchanged fields are left out
      expect(screen.getByRole("button", { name: /Hide changes/ }).getAttribute("aria-expanded")).toBe("true");
      await user.click(screen.getByRole("button", { name: /Hide changes/ }));
      await waitFor(() => expect(screen.queryByText("user_chars: 6000")).toBeNull());
    });

    it("has no rollback button anywhere: the log is read-only", async () => {
      serve([entry(1, "bonus_given", { target: "user:7", detail: { amount: 500, before: 100, after: 600 } })]);
      show();
      await screen.findByText(/gave user 7 500 bonus characters/);
      expect(screen.queryByRole("button", { name: /revert|restore|undo/i })).toBeNull();
    });
  });

  describe("long content", () => {
    const reason = "Because ".repeat(38).slice(0, 300);
    const longTarget = `voice:${UUID}-${UUID}`;
    const bigDetail = { before: { note: "y".repeat(400) }, after: { note: "z".repeat(400) }, reason };

    it("wraps a 300-character reason, a long id and a long diff on phone cards, with nothing scrolling sideways", async () => {
      shell = "mobile";
      serve([
        entry(2, "delete_requested", { target: longTarget, detail: { reason } }),
        entry(1, "limits_changed", { target: "limits", ip: "2001:0db8:85a3:0000:0000:8a2e:0370:7334", detail: bigDetail }),
      ]);
      const user = userEvent.setup();
      const { container } = show();
      await screen.findByText(`Admin 42 deleted voice ${UUID}-${UUID}`);
      const reasonLine = screen.getAllByText(`Reason: ${reason}`)[0];
      expect(reasonLine.className).toContain("wrap-anywhere");
      expect(reasonLine.closest("li")!.className).toContain("min-w-0");
      expect(screen.getByText(`Admin 42 deleted voice ${UUID}-${UUID}`).className).toContain("wrap-anywhere");
      await user.click(screen.getByRole("button", { name: /Show changes/ }));
      const line = (await screen.findByText(`note: "${"z".repeat(400)}"`)) as HTMLElement;
      expect(line.className).toContain("wrap-anywhere");
      expect(line.className).toContain("whitespace-pre-wrap");
      expect(container.querySelector(".overflow-x-auto, .overflow-x-scroll")).toBeNull();
      expect(container.querySelector("table")).toBeNull();
    });

    it("keeps the filter and its buttons at least 44 px tall on a phone", async () => {
      shell = "mobile";
      serve([entry(2, "login"), entry(1, "limits_changed", { detail: { before: 1, after: 2 } })]);
      show();
      await screen.findByText("Admin 42 signed in");
      for (const b of [screen.getByRole("button", { name: /Action/ }), screen.getByRole("button", { name: /Show changes/ }), screen.getByRole("button", { name: "Show older" })]) {
        expect(b.className).toMatch(/\bh-11\b/);
      }
    });
  });
});
