import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Me, UserDetail } from "@/lib/types";

let shell: "desktop" | "mobile" = "desktop";
vi.mock("@/app/useShell", () => ({ useShell: () => shell }));

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("@/lib/api", async () => ({ ...(await vi.importActual<typeof import("@/lib/api")>("@/lib/api")), get: api.get, post: api.post }));

const toast = vi.hoisted(() => vi.fn());
vi.mock("@/components/Toast", () => ({ useToast: () => toast, ToastProvider: ({ children }: { children: unknown }) => children }));

import { ApiError } from "@/lib/api";
import { UserPage } from "./UserPage";

function detail(extra: Partial<UserDetail> = {}): UserDetail {
  return {
    id: 42,
    joined: true,
    joined_at: "2026-10-01T00:00:00Z",
    voice: "Ada",
    readings: 120,
    spoken_chars: 50_000,
    bonus: 2500,
    referrals: 3,
    today_chars: 800,
    today_secs: 120,
    banned: false,
    updated_at: new Date(Date.now() - 3_600_000).toISOString(),
    referred_by: 7,
    language: "",
    model: "",
    emotion: "",
    voices: 2,
    dicts: 1,
    activity: [
      { day: "2026-11-26", readings: 4, chars: 900 },
      { day: "2026-11-27", readings: 6, chars: 1500 },
    ],
    ...extra,
  };
}

const me = (admin_ids: number[] = [1]): Me => ({ admin: { id: 1, name: "Root" }, admin_ids, expires_at: "2027-01-01T00:00:00Z" });

function serve(d: UserDetail = detail(), m: Me = me()) {
  api.get.mockImplementation(async (path: string) => {
    if (path === "/api/me") return m;
    if (path === `/api/users/${d.id}`) return d;
    throw new ApiError(404, "No such user.");
  });
}

let client: QueryClient;
function show(id = "42") {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <UserPage id={id} />
    </QueryClientProvider>,
  );
}

// The page's header shows at once; the user's own data has arrived when the main action is there.
const loaded = () => screen.findByRole("button", { name: "Give bonus characters" });

const openMore = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole("button", { name: "More actions" }));
};

beforeEach(() => {
  api.get.mockReset();
  api.post.mockReset();
  toast.mockReset();
  shell = "desktop";
});
afterEach(cleanup);

describe("UserPage", () => {
  it("shows every fact from the old page", async () => {
    serve();
    show();
    await loaded();
    expect(screen.getByRole("heading", { name: "User 42" })).toBeTruthy();
    const fact = (k: string) => screen.getByText(k).closest("div")!.textContent;
    expect(fact("Read today")).toContain("800 characters");
    expect(fact("Transcribed today")).toContain("2 min");
    expect(fact("Readings, all time")).toContain("120");
    expect(fact("Characters, all time")).toContain("50,000");
    expect(fact("Bonus characters")).toContain("2,500");
    expect(fact("Friends invited")).toContain("3");
    expect(fact("Invited by")).toContain("7");
    expect(fact("Voice")).toContain("Ada");
    expect(fact("Language")).toContain("Automatic");
    expect(fact("Emotion")).toContain("Automatic");
    expect(fact("Voices made")).toContain("2");
    expect(fact("Dictionaries made")).toContain("1");
    expect(screen.getByRole("link", { name: "7" }).getAttribute("href")).toBe("#/users/7");
    expect(screen.getByRole("link", { name: "2" }).getAttribute("href")).toBe("#/voices?owner=42");
    expect(screen.getByText(/Uses the private chat since/)).toBeTruthy();
    expect(await screen.findByRole("img", { name: /readings/i })).toBeTruthy();
  });

  it("says when there were no readings in 30 days, and when the person only uses groups", async () => {
    serve(detail({ activity: [], joined: false }));
    show();
    expect(await screen.findByText("No readings in the last 30 days.")).toBeTruthy();
    expect(screen.getByText(/Only uses Ellie in groups/)).toBeTruthy();
  });

  it("with a ban: shows the ban banner with its end and reason, and Lift ban", async () => {
    serve(detail({ banned: true, ban: { at: "2026-11-20T00:00:00Z", until: "2026-12-20T00:00:00Z", reason: "Spamming groups" } }));
    show();
    await loaded();
    const banner = screen.getByRole("status", { name: "Ban" });
    expect(banner.textContent).toContain("Banned");
    expect(banner.textContent).toMatch(/until/);
    expect(banner.textContent).toContain("Reason: Spamming groups");
    expect(within(banner).getByRole("button", { name: "Lift ban" })).toBeTruthy();
    // A banned person can't be banned again.
    const user = userEvent.setup();
    await openMore(user);
    expect(screen.queryByRole("menuitem", { name: /^Ban/ })).toBeNull();
  });

  it("says the ban lasts until an admin lifts it when it has no end", async () => {
    serve(detail({ banned: true, ban: { at: "2026-11-20T00:00:00Z" } }));
    show();
    await loaded();
    expect(screen.getByRole("status", { name: "Ban" }).textContent).toContain("until an admin lifts it");
  });

  it("lifts a ban: asks for a reason, posts notify, then refreshes the user and says so", async () => {
    const user = userEvent.setup();
    serve(detail({ banned: true, ban: { at: "2026-11-20T00:00:00Z" } }));
    api.post.mockResolvedValue({ notified: true });
    show();
    const invalidate = vi.spyOn(client, "invalidateQueries");
    await user.click(await screen.findByRole("button", { name: "Lift ban" }));
    const dialog = await screen.findByRole("dialog", { name: "Lift the ban on user 42" });
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "Appealed" } });
    await user.click(within(dialog).getByRole("button", { name: "Lift ban" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/users/42/unban", { notify: true, reason: "Appealed" }));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["user", "42"] });
    await waitFor(() => expect(toast).toHaveBeenCalledWith("The ban on user 42 is lifted. They were told in Telegram.", "success"));
  });

  it("shows Ban for ordinary users and hides it for IDs in /api/me's admin list", async () => {
    const user = userEvent.setup();
    serve(detail({ id: 42 }), me([1, 99]));
    show();
    await openMore(user);
    expect(screen.getByRole("menuitem", { name: /Ban/ })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Reset today's allowance" })).toBeTruthy();
    cleanup();

    serve(detail({ id: 99 }), me([1, 99]));
    show("99");
    await loaded();
    await openMore(user);
    expect(screen.getByRole("menuitem", { name: "Reset today's allowance" })).toBeTruthy();
    expect(screen.queryByRole("menuitem", { name: /Ban/ })).toBeNull();
  });

  it("gives bonus characters: amount and notify go to the old endpoint", async () => {
    const user = userEvent.setup();
    serve();
    api.post.mockResolvedValue({ after: 3000, notified: false, notify_error: "They blocked the bot." });
    show();
    const invalidate = vi.spyOn(client, "invalidateQueries");
    await user.click(await screen.findByRole("button", { name: "Give bonus characters" }));
    const dialog = await screen.findByRole("dialog", { name: "Give bonus characters" });
    expect(within(dialog).getByText(/2,500/)).toBeTruthy();
    const amount = within(dialog).getByLabelText("Characters");
    await user.clear(amount);
    await user.type(amount, "500");
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "Contest prize" } });
    await user.click(within(dialog).getByRole("button", { name: "Give 500 characters" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/users/42/bonus", { amount: 500, notify: true, reason: "Contest prize" }));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["user", "42"] });
    await waitFor(() => expect(toast).toHaveBeenCalledWith("Gave 500 bonus characters; they now have 3,000. They blocked the bot.", "success"));
  });

  it("blocks a bonus outside 1 to 100,000", async () => {
    const user = userEvent.setup();
    serve();
    show();
    await user.click(await screen.findByRole("button", { name: "Give bonus characters" }));
    const dialog = await screen.findByRole("dialog");
    const amount = within(dialog).getByLabelText("Characters");
    await user.clear(amount);
    await user.type(amount, "100001");
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "Too much" } });
    const confirm = within(dialog).getByRole("button", { name: "Give characters" });
    expect(confirm).toHaveProperty("disabled", true);
    expect(confirm.getAttribute("title")).toBe("Enter 1 to 100,000");
  });

  it("resets today's allowance", async () => {
    const user = userEvent.setup();
    serve();
    api.post.mockResolvedValue({});
    show();
    await openMore(user);
    await user.click(screen.getByRole("menuitem", { name: "Reset today's allowance" }));
    const dialog = await screen.findByRole("dialog", { name: "Reset today's allowance" });
    expect(within(dialog).getByText(/800/)).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "Support ticket" } });
    await user.click(within(dialog).getByRole("button", { name: "Reset to zero" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/users/42/reset-today", { reason: "Support ticket" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith("Today's allowance is back to full.", "success"));
  });

  it("can't reset an allowance that is already full", async () => {
    const user = userEvent.setup();
    serve(detail({ today_chars: 0, today_secs: 0 }));
    show();
    await openMore(user);
    expect(screen.getByRole("menuitem", { name: "Reset today's allowance" }).getAttribute("aria-disabled")).toBe("true");
  });

  it("bans for 7 days by default, with the four lengths to choose from", async () => {
    const user = userEvent.setup();
    serve();
    api.post.mockResolvedValue({});
    show();
    await openMore(user);
    await user.click(screen.getByRole("menuitem", { name: /Ban/ }));
    const dialog = await screen.findByRole("dialog", { name: "Ban user 42" });
    const lengths = within(dialog).getAllByRole("radio").map((r) => r.parentElement!.textContent);
    expect(lengths).toEqual(["1 day", "7 days", "30 days", "Until I lift it"]);
    await user.click(within(dialog).getByRole("radio", { name: "30 days" }));
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "Harassment" } });
    // Ban is a drag-to-confirm: the screen-reader button confirms too.
    await user.click(within(dialog).getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/users/42/ban", { days: 30, reason: "Harassment" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith("User 42 is banned for 30 days.", "success"));
  });

  it("shows the API's message when the user can't be loaded", async () => {
    api.get.mockImplementation(async (path: string) => {
      if (path === "/api/me") return me();
      throw new ApiError(404, "No such user.");
    });
    show();
    expect(await screen.findByText("No such user.")).toBeTruthy();
  });

  it("keeps long values inside the phone layout", async () => {
    shell = "mobile";
    const voice = "V".repeat(60);
    serve(detail({ id: 1234567890123, voice, bonus: 1_000_000_000, banned: true, ban: { at: "2026-11-20T00:00:00Z", reason: "R".repeat(300) } }));
    show("1234567890123");
    await loaded();
    const heading = screen.getByRole("heading", { name: "User 1234567890123" });
    expect(heading.className).toMatch(/break-all|truncate|wrap-anywhere/);
    const value = screen.getByText(voice);
    expect(value.getAttribute("title")).toBe(voice);
    expect(value.className).toMatch(/break-|truncate/);
    expect(screen.getByRole("status", { name: "Ban" }).className).toContain("break-words");
    expect(document.querySelector('[class*="overflow-x"]')).toBeNull();
  });
});
