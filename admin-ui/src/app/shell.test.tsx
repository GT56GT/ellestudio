import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/telegram", () => ({
  isTelegram: () => false,
  useBackButton: vi.fn(),
}));
vi.mock("@/lib/api", () => ({ get: vi.fn().mockResolvedValue({ bot: null, bot_online: false }) }));

import { NAV, activeSection } from "./nav";
import { DesktopShell } from "./DesktopShell";
import { MobileShell } from "./MobileShell";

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

describe("DesktopShell", () => {
  const props = { adminName: "Ada", onSignOut: () => {} };

  it("jumps to a page from the command menu", async () => {
    wrap(<DesktopShell {...props}>x</DesktopShell>);
    fireEvent.keyDown(window, { key: "k", metaKey: true });
    const box = await screen.findByRole("combobox");
    await userEvent.type(box, "audit");
    await userEvent.keyboard("{Enter}");
    expect(window.location.hash).toBe("#/audit");
  });

  it("opens a user for numeric input", async () => {
    wrap(<DesktopShell {...props}>x</DesktopShell>);
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    await userEvent.type(await screen.findByRole("combobox"), "12345");
    await userEvent.keyboard("{Enter}");
    expect(window.location.hash).toBe("#/users/12345");
  });
});

describe("MobileShell", () => {
  const props = { adminName: "Ada", onSignOut: () => {} };

  it("has no command menu", () => {
    wrap(<MobileShell {...props}>x</MobileShell>);
    fireEvent.keyDown(window, { key: "k", metaKey: true });
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("docks four pages and a More button that opens the rest", async () => {
    wrap(<MobileShell {...props}>x</MobileShell>);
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
