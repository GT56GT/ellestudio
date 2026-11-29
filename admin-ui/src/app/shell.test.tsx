import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/telegram", () => ({
  isTelegram: () => false,
  useBackButton: vi.fn(),
}));
vi.mock("@/lib/api", () => ({ get: vi.fn().mockResolvedValue({ bot: null, bot_online: false }) }));

import { NAV, activeSection } from "./nav";
import { Shell } from "./Shell";

function width(px: number) {
  act(() => {
    Object.defineProperty(window, "innerWidth", { value: px, configurable: true });
    window.dispatchEvent(new Event("resize"));
  });
}

function wrap(node: React.ReactNode) {
  return render(<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>);
}

afterEach(cleanup);
beforeEach(() => {
  window.location.hash = "#/";
});

describe("NAV", () => {
  it("has the dock items first and the rest for the More sheet", () => {
    expect(NAV.filter((n) => n.dock).map((n) => n.label)).toEqual(["Overview", "Users", "Groups", "Voices"]);
    expect(NAV.filter((n) => !n.dock).map((n) => n.label)).toEqual(["Announcements", "Settings", "Audit log", "Sessions"]);
  });
  it("maps detail routes to their section", () => {
    expect(activeSection("/users/42")).toBe("/users");
    expect(activeSection("/")).toBe("/");
    expect(activeSection("/nope")).toBe("/");
  });
});

describe("Shell on a desktop window", () => {
  const props = { adminName: "Ada", onSignOut: () => {} };
  beforeEach(() => width(1400));

  it("jumps to a page from the command menu", async () => {
    wrap(<Shell {...props}>x</Shell>);
    fireEvent.keyDown(window, { key: "k", metaKey: true });
    const box = await screen.findByRole("combobox");
    await userEvent.type(box, "audit");
    await userEvent.keyboard("{Enter}");
    expect(window.location.hash).toBe("#/audit");
  });

  it("opens a user for numeric input", async () => {
    wrap(<Shell {...props}>x</Shell>);
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    await userEvent.type(await screen.findByRole("combobox"), "12345");
    await userEvent.keyboard("{Enter}");
    expect(window.location.hash).toBe("#/users/12345");
  });
});

describe("Shell on a phone-width window", () => {
  const props = { adminName: "Ada", onSignOut: () => {} };
  beforeEach(() => width(375));

  it("has no command menu", () => {
    wrap(<Shell {...props}>x</Shell>);
    fireEvent.keyDown(window, { key: "k", metaKey: true });
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("docks four pages and a More button that opens the rest", async () => {
    wrap(<Shell {...props}>x</Shell>);
    const dock = screen.getByRole("navigation", { name: "Main" });
    expect(within(dock).getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual([
      "Overview",
      "Users",
      "Groups",
      "Voices",
      "More",
    ]);
    await userEvent.click(within(dock).getByRole("button", { name: "More" }));
    const sheet = await screen.findByRole("dialog");
    for (const l of ["Announcements", "Settings", "Audit log", "Sessions"]) expect(within(sheet).getByText(l)).toBeTruthy();
    await userEvent.click(within(sheet).getByText("Settings"));
    expect(window.location.hash).toBe("#/settings");
  });
});

describe("Shell across the 768 px edge", () => {
  const props = { adminName: "Ada", onSignOut: () => {} };

  it("swaps only the chrome: ⌘K stops on a phone width and works again on desktop", async () => {
    width(1400);
    wrap(<Shell {...props}>x</Shell>);
    width(375);
    fireEvent.keyDown(window, { key: "k", metaKey: true });
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.getByRole("button", { name: "More" })).toBeTruthy();
    width(1400);
    expect(screen.queryByRole("button", { name: "More" })).toBeNull();
    fireEvent.keyDown(window, { key: "k", metaKey: true });
    expect(await screen.findByRole("combobox")).toBeTruthy();
  });

  it("closes the More sheet when the window grows past the phone width", async () => {
    width(375);
    wrap(<Shell {...props}>x</Shell>);
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    await screen.findByRole("dialog");
    width(1400);
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    width(375);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
