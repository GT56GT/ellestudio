import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Overrides, StatusLimits } from "@/lib/types";

let shell: "desktop" | "mobile" = "desktop";
vi.mock("@/app/useShell", () => ({ useShell: () => shell }));

let inTelegram = false;
vi.mock("@/lib/telegram", async () => ({ ...(await vi.importActual<typeof import("@/lib/telegram")>("@/lib/telegram")), isTelegram: () => inTelegram }));

// Nothing here reaches the network: the API client is a mock, so no test can change real limits
// or pause real voice work.
const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("@/lib/api", async () => ({ ...(await vi.importActual<typeof import("@/lib/api")>("@/lib/api")), get: api.get, post: api.post }));

import { ApiError } from "@/lib/api";
import { ToastProvider } from "@/components/Toast";
import { SettingsPage } from "./SettingsPage";
import { SETTINGS_KEY } from "./useSettings";

const defaults: StatusLimits = {
  user_chars: 5000,
  user_audio_secs: 600,
  user_creations: 3,
  user_dicts: 2,
  max_tts_chars: 1000,
  studio_chars: 200000,
  studio_audio_secs: 7200,
  group_chars: 20000,
  group_secs: 1800,
  groups_total_chars: 400000,
  groups_total_secs: 14400,
  group_cooldown_secs: 5,
  referral_bonus: 1500,
  referral_daily_cap: 10,
};

interface Data {
  overrides: Overrides;
  defaults: StatusLimits | null;
  limits: StatusLimits | null;
  bot_online: boolean;
}

let data: Data;
function serve(extra: Partial<Data> = {}) {
  data = { overrides: {}, defaults, limits: defaults, bot_online: true, ...extra };
  api.get.mockImplementation(async (path: string) => {
    if (path === "/api/settings") return structuredClone(data);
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
        <SettingsPage />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

const field = (name: RegExp | string) => screen.findByLabelText(name) as Promise<HTMLInputElement>;
const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
const button = (name: RegExp | string) => screen.getByRole("button", { name });
const tab = (name: string) => screen.getByRole("tab", { name: new RegExp(name) });

async function fillReason(dialog: HTMLElement, text = "Cartesia credits are low") {
  type(within(dialog).getByLabelText("Reason"), text);
}

beforeEach(() => {
  api.get.mockReset();
  api.post.mockReset();
  shell = "desktop";
  inTelegram = false;
  window.location.hash = "#/settings";
});
afterEach(() => {
  cleanup();
  delete window.Telegram;
});

describe("SettingsPage: the fields", () => {
  it("shows each default as the placeholder, with minutes for the time fields", async () => {
    serve();
    show();
    expect((await field("Characters read aloud (chars)")).placeholder).toBe("5,000 (default)");
    expect(screen.getByLabelText(/Transcription \(min\)/)).toHaveProperty("placeholder", "10 (default)");
    expect(screen.getByLabelText("New voices")).toHaveProperty("placeholder", "3 (default)");
    await userEvent.setup().click(tab("Groups"));
    expect(screen.getByLabelText(/Wait between one person's requests \(s\)/)).toHaveProperty("placeholder", "5 (default)");
    expect(screen.getByLabelText(/Transcription per group, per day \(min\)/)).toHaveProperty("placeholder", "30 (default)");
  });

  it("groups the fields in four tabs, with each group's note", async () => {
    const user = userEvent.setup();
    serve();
    show();
    await field("Characters read aloud (chars)");
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Each person", "Everyone", "Groups", "Invites"]);
    expect(screen.getByText("Admins are never limited.")).toBeTruthy();
    await user.click(tab("Everyone"));
    expect(screen.getByText("Protects your Cartesia credits. 0 means no cap.")).toBeTruthy();
    await user.click(tab("Groups"));
    expect(screen.getByText("Group admins can lower their own group's limits, never raise them.")).toBeTruthy();
    await user.click(tab("Invites"));
    expect(screen.getByText("Bonus characters for a new user and the friend who invited them. 0 turns invites off.")).toBeTruthy();
    expect(screen.getByLabelText(/Rewards an inviter can earn a day/)).toBeTruthy();
  });

  it("shows a saved override in its field, minutes converted, and what is in force now", async () => {
    serve({ overrides: { daily_chars: 8000, daily_audio_secs: 1200 }, limits: { ...defaults, user_chars: 8000, user_audio_secs: 1200 } });
    show();
    expect((await field("Characters read aloud (chars)")).value).toBe("8000");
    expect((screen.getByLabelText(/Transcription \(min\)/) as HTMLInputElement).value).toBe("20");
    expect(screen.getAllByText(/In use now: 8,000/).length).toBe(1);
    expect(screen.getByText(/In use now: 20 min/)).toBeTruthy();
  });

  it("only takes digits", async () => {
    serve();
    show();
    const box = await field("Characters read aloud (chars)");
    type(box, "12ab3");
    expect(box.value).toBe("123");
    expect(box.inputMode).toBe("numeric");
  });
});

describe("SettingsPage: saving", () => {
  it("sends minutes as seconds: 10 becomes 600", async () => {
    const user = userEvent.setup();
    serve();
    show();
    type(await field(/Transcription \(min\)/), "10");
    await user.click(button("Save limits"));
    const dialog = await screen.findByRole("dialog", { name: "Save limits" });
    expect(within(dialog).getByText(/Transcription: 10/)).toBeTruthy();
    await fillReason(dialog);
    api.post.mockResolvedValueOnce({ overrides: { daily_audio_secs: 600 } });
    await user.click(within(dialog).getByRole("button", { name: "Save limits" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/settings", { overrides: { daily_audio_secs: 600 }, reason: "Cartesia credits are low" }));
  });

  it("sends a cleared field absent, never 0, so it goes back to the default", async () => {
    const user = userEvent.setup();
    serve({ overrides: { daily_chars: 8000, daily_creations: 5 } });
    show();
    type(await field("Characters read aloud (chars)"), "");
    await user.click(button("Save limits"));
    const dialog = await screen.findByRole("dialog", { name: "Save limits" });
    expect(within(dialog).getByText("Characters read aloud: back to the default (5,000)")).toBeTruthy();
    await fillReason(dialog);
    api.post.mockResolvedValueOnce({ overrides: { daily_creations: 5 } });
    await user.click(within(dialog).getByRole("button", { name: "Save limits" }));
    await waitFor(() => expect(api.post).toHaveBeenCalled());
    const body = api.post.mock.calls[0][1] as { overrides: Record<string, number> };
    expect(body.overrides).toEqual({ daily_creations: 5 });
    expect("daily_chars" in body.overrides).toBe(false);
  });

  it("keeps a typed 0 as 0 (it means no cap), and offers a button to go back to the default", async () => {
    const user = userEvent.setup();
    serve();
    show();
    await user.click(await screen.findByRole("tab", { name: /Everyone/ }));
    const box = (await field(/^Characters \(chars\)/)) as HTMLInputElement;
    type(box, "0");
    expect(button("Use default for Characters")).toBeTruthy();
    await user.click(button("Save limits"));
    const dialog = await screen.findByRole("dialog", { name: "Save limits" });
    await fillReason(dialog);
    api.post.mockResolvedValueOnce({ overrides: { studio_daily_chars: 0 } });
    await user.click(within(dialog).getByRole("button", { name: "Save limits" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/settings", { overrides: { studio_daily_chars: 0 }, reason: "Cartesia credits are low" }));
  });

  it("leaves an untouched stored value exactly as it was, even when the minutes shown are rounded", async () => {
    const user = userEvent.setup();
    serve({ overrides: { daily_audio_secs: 90 } });
    show();
    type(await field("Characters read aloud (chars)"), "7000");
    await user.click(button("Save limits"));
    const dialog = await screen.findByRole("dialog", { name: "Save limits" });
    await fillReason(dialog);
    api.post.mockResolvedValueOnce({ overrides: {} });
    await user.click(within(dialog).getByRole("button", { name: "Save limits" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/settings", { overrides: { daily_chars: 7000, daily_audio_secs: 90 }, reason: "Cartesia credits are low" }));
  });

  it("shows the server's 'Check the numbers' error inside the dialog, and keeps the edits", async () => {
    const user = userEvent.setup();
    serve();
    show();
    const box = await field("Longest text in one message (chars)");
    type(box, "0");
    await user.click(button("Save limits"));
    const dialog = await screen.findByRole("dialog", { name: "Save limits" });
    await fillReason(dialog);
    api.post.mockRejectedValueOnce(new ApiError(400, "Check the numbers: longest text can't be 0."));
    await user.click(within(dialog).getByRole("button", { name: "Save limits" }));
    expect(await within(dialog).findByText("Check the numbers: longest text can't be 0.")).toBeTruthy();
    // Still open, still editable.
    expect(screen.getByRole("dialog", { name: "Save limits" })).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(((await field("Longest text in one message (chars)")) as HTMLInputElement).value).toBe("0");
  });

  it("toasts after saving, reseeds the draft from the response, and has nothing left to save", async () => {
    const user = userEvent.setup();
    serve();
    show();
    type(await field("Characters read aloud (chars)"), "7000");
    expect(screen.getByText("1 unsaved change")).toBeTruthy();
    await user.click(button("Save limits"));
    const dialog = await screen.findByRole("dialog", { name: "Save limits" });
    await fillReason(dialog);
    api.post.mockImplementationOnce(async () => {
      data = { ...data, overrides: { daily_chars: 7000 } };
      return { overrides: { daily_chars: 7000 } };
    });
    await user.click(within(dialog).getByRole("button", { name: "Save limits" }));
    expect(await screen.findByText("Saved. Ellie uses the new limits within 30 seconds.")).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(api.get.mock.calls.filter((c) => c[0] === "/api/settings").length).toBeGreaterThan(1));
    expect((await field("Characters read aloud (chars)") as HTMLInputElement).value).toBe("7000");
    expect(screen.getByText("Empty fields use the server's defaults.")).toBeTruthy();
    expect((button("Save limits") as HTMLButtonElement).disabled).toBe(true);
  });

  it("disables Save until something changed, and counts unsaved changes per tab", async () => {
    const user = userEvent.setup();
    serve();
    show();
    await field("Characters read aloud (chars)");
    expect((button("Save limits") as HTMLButtonElement).disabled).toBe(true);
    type(screen.getByLabelText("Characters read aloud (chars)"), "6000");
    expect((button("Save limits") as HTMLButtonElement).disabled).toBe(false);
    expect(tab("Each person").textContent).toContain("1");
    await user.click(button("Discard changes"));
    expect((screen.getByLabelText("Characters read aloud (chars)") as HTMLInputElement).value).toBe("");
    expect((button("Save limits") as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("SettingsPage: unsaved edits and refetches", () => {
  it("keeps the admin's edit and takes another admin's change to a field they did not touch, without counting it as theirs", async () => {
    serve();
    show();
    type(await field("Characters read aloud (chars)"), "6000");
    // Someone else sets another limit; the page reads again.
    data = { ...data, overrides: { daily_creations: 7 } };
    await act(async () => void (await client.invalidateQueries({ queryKey: SETTINGS_KEY })));
    await waitFor(() => expect((screen.getByLabelText("New voices") as HTMLInputElement).value).toBe("7"));
    expect((screen.getByLabelText("Characters read aloud (chars)") as HTMLInputElement).value).toBe("6000");
    expect(screen.getByText("1 unsaved change")).toBeTruthy();
    expect(tab("Each person").textContent).toContain("1");
  });

  it("keeps the admin's edit when the server changed the same field, and still shows it as a change", async () => {
    serve({ overrides: { daily_chars: 8000 } });
    show();
    type(await field("Characters read aloud (chars)"), "6000");
    data = { ...data, overrides: { daily_chars: 9000 } };
    await act(async () => void (await client.invalidateQueries({ queryKey: SETTINGS_KEY })));
    await waitFor(() => expect(api.get.mock.calls.filter((c) => c[0] === "/api/settings").length).toBeGreaterThan(1));
    expect((screen.getByLabelText("Characters read aloud (chars)") as HTMLInputElement).value).toBe("6000");
    expect(screen.getByText("1 unsaved change")).toBeTruthy();
  });

  it("saving after another admin's change keeps that change", async () => {
    const user = userEvent.setup();
    serve();
    show();
    type(await field("Characters read aloud (chars)"), "6000");
    data = { ...data, overrides: { daily_creations: 7 } };
    await act(async () => void (await client.invalidateQueries({ queryKey: SETTINGS_KEY })));
    await waitFor(() => expect((screen.getByLabelText("New voices") as HTMLInputElement).value).toBe("7"));
    await user.click(button("Save limits"));
    const dialog = await screen.findByRole("dialog", { name: "Save limits" });
    expect(within(dialog).queryByText(/New voices/)).toBeNull();
    await fillReason(dialog);
    api.post.mockResolvedValueOnce({ overrides: { daily_chars: 6000, daily_creations: 7 } });
    await user.click(within(dialog).getByRole("button", { name: "Save limits" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/settings", { overrides: { daily_chars: 6000, daily_creations: 7 }, reason: "Cartesia credits are low" }));
  });

  it("shows the saved values while the refetch after a save is still pending, and a second save keeps them", async () => {
    const user = userEvent.setup();
    serve();
    show();
    type(await field("Characters read aloud (chars)"), "7000");
    await user.click(button("Save limits"));
    let dialog = await screen.findByRole("dialog", { name: "Save limits" });
    await fillReason(dialog);
    // The server has the new value, but the read that would show it is held open.
    let release: (d: Data) => void = () => {};
    api.post.mockImplementationOnce(async () => {
      api.get.mockImplementation(() => new Promise((r) => (release = r)));
      return { overrides: { daily_chars: 7000 } };
    });
    await user.click(within(dialog).getByRole("button", { name: "Save limits" }));
    await screen.findByText("Saved. Ellie uses the new limits within 30 seconds.");
    expect((screen.getByLabelText("Characters read aloud (chars)") as HTMLInputElement).value).toBe("7000");
    expect((button("Save limits") as HTMLButtonElement).disabled).toBe(true);
    // Edit another field before the read returns, and save again.
    type(screen.getByLabelText("New voices"), "4");
    await user.click(button("Save limits"));
    dialog = await screen.findByRole("dialog", { name: "Save limits" });
    await fillReason(dialog);
    api.post.mockResolvedValueOnce({ overrides: { daily_chars: 7000, daily_creations: 4 } });
    await user.click(within(dialog).getByRole("button", { name: "Save limits" }));
    await waitFor(() => expect(api.post).toHaveBeenLastCalledWith("/api/settings", { overrides: { daily_chars: 7000, daily_creations: 4 }, reason: "Cartesia credits are low" }));
    await act(async () => release({ ...data, overrides: { daily_chars: 7000 } }));
  });

  it("takes the new values when nothing is being edited", async () => {
    serve();
    show();
    await field("Characters read aloud (chars)");
    data = { ...data, overrides: { daily_chars: 9000 } };
    await act(async () => void (await client.invalidateQueries({ queryKey: SETTINGS_KEY })));
    await waitFor(() => expect((screen.getByLabelText("Characters read aloud (chars)") as HTMLInputElement).value).toBe("9000"));
  });

  it("keeps edits when the data is read again with the same values", async () => {
    serve({ overrides: { daily_chars: 8000 } });
    show();
    type(await field("Characters read aloud (chars)"), "8100");
    await act(async () => void (await client.invalidateQueries({ queryKey: SETTINGS_KEY })));
    await waitFor(() => expect(api.get.mock.calls.filter((c) => c[0] === "/api/settings").length).toBeGreaterThan(1));
    expect((screen.getByLabelText("Characters read aloud (chars)") as HTMLInputElement).value).toBe("8100");
  });
});

describe("SettingsPage: the bot hasn't reported", () => {
  it("renders the notice with empty placeholders, and never crashes, when defaults and limits are null", async () => {
    serve({ defaults: null, limits: null, bot_online: false });
    show();
    const box = await field("Characters read aloud (chars)");
    expect(screen.getByText("Ellie hasn't reported its defaults yet, so empty fields show no default. They fill in once the latest bot is running.")).toBeTruthy();
    expect(box.placeholder).toBe("Default");
    expect(screen.queryByText(/In use now/)).toBeNull();
    await userEvent.setup().click(tab("Groups"));
    expect((screen.getByLabelText(/Transcription per group, per day \(min\)/) as HTMLInputElement).placeholder).toBe("Default");
    // A change can still be saved, and says "back to the default" without a number.
    type(box, "100");
    type(box, "");
    expect((button("Save limits") as HTMLButtonElement).disabled).toBe(true);
  });

  it("says so when Ellie is offline but has reported before", async () => {
    serve({ bot_online: false });
    show();
    await field("Characters read aloud (chars)");
    expect(screen.getByText(/Ellie isn't connected right now/)).toBeTruthy();
    expect(screen.queryByText(/hasn't reported its defaults/)).toBeNull();
  });

  it("shows neither notice when Ellie is online and has reported", async () => {
    serve();
    show();
    await field("Characters read aloud (chars)");
    expect(screen.queryByText(/hasn't reported/)).toBeNull();
    expect(screen.queryByText(/isn't connected/)).toBeNull();
  });
});

describe("SettingsPage: emergency pause", () => {
  it("pauses with a drag to confirm, a reason, and paused: true", async () => {
    const user = userEvent.setup();
    serve();
    show();
    expect(await screen.findByText("Emergency pause")).toBeTruthy();
    expect(screen.getByText("Stops all new voice work at once, for example during a Cartesia incident. Menus and settings keep working.")).toBeTruthy();
    await user.click(button("Pause voice work"));
    const dialog = await screen.findByRole("dialog", { name: "Pause voice work" });
    expect(within(dialog).getByText(/Within 30 seconds, nobody can start a reading, transcription or new voice until you resume/)).toBeTruthy();
    await fillReason(dialog, "Cartesia incident");
    api.post.mockResolvedValueOnce({});
    expect(within(dialog).getByRole("slider", { name: "Pause voice work" })).toBeTruthy();
    expect(within(dialog).queryByRole("button", { name: "Pause voice work" })).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/pause", { paused: true, reason: "Cartesia incident" }));
    expect(await screen.findByText("Voice work pauses within 30 seconds.")).toBeTruthy();
  });

  it("when paused, says so and offers Resume with a plain confirm", async () => {
    const user = userEvent.setup();
    serve({ overrides: { paused: true } });
    show();
    expect(await screen.findByText("Voice work is paused")).toBeTruthy();
    expect(screen.getByText(/People see “Ellie is taking a short break” and aren't charged/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Pause voice work" })).toBeNull();
    await user.click(button("Resume voice work"));
    const dialog = await screen.findByRole("dialog", { name: "Resume voice work" });
    await fillReason(dialog, "Incident is over");
    api.post.mockResolvedValueOnce({});
    await user.click(within(dialog).getByRole("button", { name: "Resume voice work" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/pause", { paused: false, reason: "Incident is over" }));
    expect(await screen.findByText("Voice work resumes within 30 seconds.")).toBeTruthy();
  });

  it("does not send the limits when pausing, and keeps unsaved edits", async () => {
    const user = userEvent.setup();
    serve();
    show();
    type(await field("Characters read aloud (chars)"), "6000");
    await user.click(button("Pause voice work"));
    const dialog = await screen.findByRole("dialog", { name: "Pause voice work" });
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect((screen.getByLabelText("Characters read aloud (chars)") as HTMLInputElement).value).toBe("6000");
    expect(api.post).not.toHaveBeenCalled();
  });
});

describe("SettingsPage: loading and errors", () => {
  it("shows a full-page error with Try again when there is no data", async () => {
    api.get.mockImplementation(async () => {
      throw new ApiError(500, "Something broke.");
    });
    show();
    expect(await screen.findByText("Something broke.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
    expect(screen.queryByRole("tablist")).toBeNull();
  });

  it("keeps the form and shows the error above it when a later read fails", async () => {
    serve();
    show();
    type(await field("Characters read aloud (chars)"), "6000");
    api.get.mockImplementation(async () => {
      throw new ApiError(500, "Couldn't refresh.");
    });
    await act(async () => void (await client.invalidateQueries({ queryKey: SETTINGS_KEY })));
    expect(await screen.findByText("Couldn't refresh.")).toBeTruthy();
    expect((screen.getByLabelText("Characters read aloud (chars)") as HTMLInputElement).value).toBe("6000");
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

describe("SettingsPage: inside Telegram", () => {
  beforeEach(() => {
    inTelegram = true;
    shell = "mobile";
  });

  it("shows Save limits on the MainButton only while there are unsaved changes, and leaves the in-page Save out", async () => {
    const tg = fakeMainButton();
    serve();
    show();
    await field("Characters read aloud (chars)");
    expect(tg.state.visible).toBe(false);
    expect(screen.queryByRole("button", { name: "Save limits" })).toBeNull();
    type(screen.getByLabelText("Characters read aloud (chars)"), "6000");
    await waitFor(() => expect(tg.state.visible).toBe(true));
    expect(tg.state.text).toBe("Save limits");
    expect(tg.state.enabled).toBe(true);
    expect(screen.queryByRole("button", { name: "Save limits" })).toBeNull();
    type(screen.getByLabelText("Characters read aloud (chars)"), "");
    await waitFor(() => expect(tg.state.visible).toBe(false));
  });

  it("opens the confirm sheet from the MainButton, hides itself while it is open, and comes back if it is cancelled", async () => {
    const user = userEvent.setup();
    const tg = fakeMainButton();
    serve();
    show();
    type(await field("Characters read aloud (chars)"), "6000");
    await waitFor(() => expect(tg.state.visible).toBe(true));
    await tg.press();
    const sheet = await screen.findByRole("dialog", { name: "Save limits" });
    await waitFor(() => expect(tg.state.visible).toBe(false));
    expect(tg.state.handler).toBeNull();
    await user.click(within(sheet).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(tg.state.visible).toBe(true));
  });

  it("opens one sheet however fast the MainButton is tapped", async () => {
    const tg = fakeMainButton();
    serve();
    show();
    type(await field("Characters read aloud (chars)"), "6000");
    await waitFor(() => expect(tg.state.visible).toBe(true));
    const press = tg.state.handler!;
    // Two taps in the same tick, before the page has re-rendered.
    await act(async () => {
      press();
      press();
    });
    expect(await screen.findAllByRole("dialog", { name: "Save limits" })).toHaveLength(1);
  });

  it("hides the MainButton after a save, because nothing is left to save", async () => {
    const user = userEvent.setup();
    const tg = fakeMainButton();
    serve();
    show();
    type(await field("Characters read aloud (chars)"), "6000");
    await waitFor(() => expect(tg.state.visible).toBe(true));
    await tg.press();
    const sheet = await screen.findByRole("dialog", { name: "Save limits" });
    await fillReason(sheet);
    api.post.mockImplementationOnce(async () => {
      data = { ...data, overrides: { daily_chars: 6000 } };
      return { overrides: { daily_chars: 6000 } };
    });
    await user.click(within(sheet).getByRole("button", { name: "Save limits" }));
    await screen.findByText("Saved. Ellie uses the new limits within 30 seconds.");
    await waitFor(() => expect(tg.state.visible).toBe(false));
  });

  it("never touches the MainButton outside Telegram", async () => {
    inTelegram = false;
    shell = "desktop";
    const tg = fakeMainButton();
    serve();
    show();
    type(await field("Characters read aloud (chars)"), "6000");
    expect(tg.state.shown).toBe(0);
    expect(button("Save limits")).toBeTruthy();
  });
});
