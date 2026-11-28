import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Session } from "@/lib/types";

let shell: "desktop" | "mobile" = "desktop";
vi.mock("@/app/useShell", () => ({ useShell: () => shell }));

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("@/lib/api", async () => ({ ...(await vi.importActual<typeof import("@/lib/api")>("@/lib/api")), get: api.get, post: api.post }));

import { ApiError } from "@/lib/api";
import { ToastProvider } from "@/components/Toast";
import { SessionsPage } from "./SessionsPage";

const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120.0 Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1";

function session(id: string, extra: Partial<Session> = {}): Session {
  return {
    id,
    created_at: "2026-11-01T08:00:00Z",
    last_seen: new Date(Date.now() - 5 * 60_000).toISOString(),
    expires_at: "2026-11-01T20:00:00Z",
    user_agent: MAC,
    ip: "203.0.113.9",
    current: false,
    ...extra,
  };
}

let list: Session[];
let signedOut: ReturnType<typeof vi.fn<() => void>>;
let client: QueryClient;

function show() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <SessionsPage onSignedOut={signedOut} />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  api.get.mockReset();
  api.post.mockReset();
  shell = "desktop";
  signedOut = vi.fn<() => void>();
  list = [session("aaaaaaaaaaaaaaaa", { current: true }), session("bbbbbbbbbbbbbbbb", { user_agent: IPHONE, ip: "" }), session("cccccccccccccccc")];
  api.get.mockImplementation(async () => ({ sessions: list }));
  api.post.mockResolvedValue(undefined);
});
afterEach(cleanup);

describe("SessionsPage", () => {
  it("lists each device with when it signed in, was last active, where from and when it ends", async () => {
    show();
    expect(await screen.findAllByText("Chrome on macOS")).toHaveLength(2);
    expect(screen.getByText("Safari on iOS")).toBeTruthy();
    expect(screen.getByText("This device")).toBeTruthy();
    expect(screen.getAllByText(/active 5 min ago/)).toHaveLength(3);
    expect(screen.getAllByText(/from 203\.0\.113\.9/)).toHaveLength(2); // the phone has no address, so no "from"
    expect(screen.getAllByText(/Ends /)).toHaveLength(3);
    expect(screen.getByText(/Sessions end after 12 hours, or after 2 hours without activity/)).toBeTruthy();
    expect(screen.getByText(/ADMIN_USER_IDS/)).toBeTruthy();
  });

  it("signs the other devices out through the revoke-others endpoint, after a confirmation with a reason", async () => {
    const user = userEvent.setup();
    show();
    await screen.findByText("Safari on iOS");
    await user.click(screen.getByRole("button", { name: "Sign out other devices" }));
    expect(api.post).not.toHaveBeenCalled(); // nothing until confirmed
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/every other device/i)).toBeTruthy();
    // The confirm button stays off until there is a reason.
    expect((within(dialog).getByRole("button", { name: "Sign out other devices" }) as HTMLButtonElement).disabled).toBe(true);
    await user.type(within(dialog).getByLabelText("Reason"), "Lost my laptop");
    list = [list[0]];
    await user.click(within(dialog).getByRole("button", { name: "Sign out other devices" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
    expect(api.post.mock.calls[0][0]).toBe("/api/sessions/revoke-others");
    expect(api.post.mock.calls[0][1]).toMatchObject({ reason: "Lost my laptop" });
    await waitFor(() => expect(screen.queryByText("Safari on iOS")).toBeNull()); // the list is read again
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(signedOut).not.toHaveBeenCalled();
  });

  it("disables Sign out other devices when there are no other devices", async () => {
    list = [list[0]];
    show();
    await screen.findByText("This device");
    expect((screen.getByRole("button", { name: "Sign out other devices" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("signs one other device out, then reads the list again", async () => {
    const user = userEvent.setup();
    show();
    await screen.findByText("Safari on iOS");
    const card = screen.getByText("Safari on iOS").closest("li")!;
    await user.click(within(card).getByRole("button", { name: /Sign out this device/ }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Reason"), "Not mine");
    list = list.filter((s) => s.id !== "bbbbbbbbbbbbbbbb");
    await user.click(within(dialog).getByRole("button", { name: /^Sign out this device$/ }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/sessions/bbbbbbbbbbbbbbbb/revoke", expect.objectContaining({ reason: "Not mine" })));
    await waitFor(() => expect(screen.queryByText("Safari on iOS")).toBeNull());
    expect(signedOut).not.toHaveBeenCalled();
  });

  it("signing out this device leaves the panel", async () => {
    const user = userEvent.setup();
    show();
    await screen.findByText("This device");
    const card = screen.getByText("This device").closest("li")!;
    await user.click(within(card).getByRole("button", { name: /^Sign out/ }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Reason"), "Done for today");
    await user.click(within(dialog).getByRole("button", { name: /^Sign out$/ }));
    await waitFor(() => expect(signedOut).toHaveBeenCalledTimes(1));
    expect(api.post.mock.calls[0][0]).toBe("/api/sessions/aaaaaaaaaaaaaaaa/revoke");
  });

  it("keeps the error in the dialog when the server refuses, so it can be tried again", async () => {
    api.post.mockRejectedValueOnce(new ApiError(404, "That session has already ended."));
    const user = userEvent.setup();
    show();
    await screen.findByText("Safari on iOS");
    const card = screen.getByText("Safari on iOS").closest("li")!;
    await user.click(within(card).getByRole("button", { name: /Sign out this device/ }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Reason"), "Not mine");
    await user.click(within(dialog).getByRole("button", { name: /^Sign out this device$/ }));
    expect(await within(dialog).findByText("That session has already ended.")).toBeTruthy();
  });

  it("shows a failed load with a retry, and a failed refresh inline above the list", async () => {
    const serve = api.get.getMockImplementation()!;
    api.get.mockImplementation(async (path: string) => {
      if (path === "/api/sessions") throw new ApiError(500, "Couldn't load sessions.");
      return serve(path);
    });
    const user = userEvent.setup();
    show();
    expect(await screen.findByText("Couldn't load sessions.")).toBeTruthy();
    api.get.mockImplementation(serve);
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("This device");
    api.get.mockImplementation(async (path: string) => {
      if (path === "/api/sessions") throw new ApiError(500, "Couldn't refresh.");
      return serve(path);
    });
    await client.invalidateQueries({ queryKey: ["sessions"] });
    expect(await screen.findByText("Couldn't refresh.")).toBeTruthy();
    expect(screen.getByText("This device")).toBeTruthy(); // the list stays
  });

  describe("on a phone", () => {
    beforeEach(() => {
      shell = "mobile";
    });

    it("stacks the devices as cards with 44 px buttons and nothing scrolling sideways", async () => {
      list = [session("aaaaaaaaaaaaaaaa", { current: true, user_agent: IPHONE, ip: "2001:0db8:85a3:0000:0000:8a2e:0370:7334" }), session("bbbbbbbbbbbbbbbb")];
      const { container } = show();
      await screen.findByText("This device");
      const buttons = screen.getAllByRole("button", { name: /Sign out/ });
      expect(buttons.length).toBe(3);
      for (const b of buttons) expect(b.className).toMatch(/\bh-11\b/);
      expect(container.querySelector(".overflow-x-auto, .overflow-x-scroll")).toBeNull();
      expect(container.querySelector("table")).toBeNull();
      const meta = screen.getByText(/from 2001:0db8/);
      expect(meta.className).toContain("wrap-anywhere");
    });
  });
});
