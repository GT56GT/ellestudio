import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/telegram", async () => ({
  ...(await vi.importActual<typeof import("@/lib/telegram")>("@/lib/telegram")),
  isTelegram: () => true,
}));
vi.mock("@/lib/api", () => ({
  get: vi.fn().mockResolvedValue({ bot: null, bot_online: false }),
  post: vi.fn(),
  ApiError: class extends Error {},
}));

import { Shell } from "./Shell";
import { Page } from "@/components/Page";
import { ConfirmAction } from "@/components/ConfirmAction";
import { useState } from "react";

// A fake Telegram BackButton that keeps its real state: visible, and its click handlers.
function fakeBackButton() {
  const handlers = new Set<() => void>();
  const bb = {
    visible: false,
    show: vi.fn(() => void (bb.visible = true)),
    hide: vi.fn(() => void (bb.visible = false)),
    onClick: vi.fn((fn: () => void) => void handlers.add(fn)),
    offClick: vi.fn((fn: () => void) => void handlers.delete(fn)),
    press: () => handlers.forEach((fn) => fn()),
  };
  (window as unknown as { Telegram: unknown }).Telegram = { WebApp: { BackButton: bb } };
  return bb;
}

function app(back?: { label: string; to: string }) {
  return (
    <QueryClientProvider client={new QueryClient()}>
      <Shell adminName="Ada" onSignOut={() => {}}>
        <Page title="User 1" back={back}>
          x
        </Page>
      </Shell>
    </QueryClientProvider>
  );
}

// A page with a button that opens a ConfirmAction, the way the real screens will.
function Confirming() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Ask</button>
      {open && <ConfirmAction title="Ban Ada" summary="Stops Ada." confirmLabel="Ban" path="/x" onDone={() => {}} onClose={() => setOpen(false)} />}
    </>
  );
}

function confirmApp(back?: { label: string; to: string }) {
  return (
    <QueryClientProvider client={new QueryClient()}>
      <Shell adminName="Ada" onSignOut={() => {}}>
        <Page title="User 1" back={back}>
          <Confirming />
        </Page>
      </Shell>
    </QueryClientProvider>
  );
}

let bb: ReturnType<typeof fakeBackButton>;
beforeEach(() => {
  window.location.hash = "#/users/1";
  bb = fakeBackButton();
});
afterEach(() => {
  cleanup();
  delete (window as unknown as { Telegram?: unknown }).Telegram;
});

describe("Telegram BackButton in the phone shell", () => {
  it("is visible after the first mount of a page with back, and goes back", () => {
    render(app({ label: "All users", to: "/users" }));
    expect(bb.visible).toBe(true);
    act(() => bb.press());
    expect(window.location.hash).toBe("#/users");
  });

  it("stays hidden on a page without back", () => {
    render(app());
    expect(bb.visible).toBe(false);
  });

  it("is hidden again when the page loses its back", () => {
    const { rerender } = render(app({ label: "All users", to: "/users" }));
    expect(bb.visible).toBe(true);
    rerender(app());
    expect(bb.visible).toBe(false);
  });

  it("gives an open sheet priority, and restores the page's back when it closes", async () => {
    render(app({ label: "All users", to: "/users" }));
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    await screen.findByRole("dialog");
    expect(bb.visible).toBe(true);
    act(() => bb.press());
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(window.location.hash).toBe("#/users/1"); // closed the sheet, did not navigate
    expect(bb.visible).toBe(true);
    act(() => bb.press());
    expect(window.location.hash).toBe("#/users");
  });

  it("an open sheet shows the button even on a page without back, and hides it on close", async () => {
    render(app());
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    await screen.findByRole("dialog");
    expect(bb.visible).toBe(true);
    act(() => bb.press());
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(bb.visible).toBe(false);
  });

  it("an open confirm sheet keeps the button, closes on press, then the page's back returns", async () => {
    render(confirmApp({ label: "All users", to: "/users" }));
    await userEvent.click(screen.getByRole("button", { name: "Ask" }));
    await screen.findByRole("dialog", { name: "Ban Ada" });
    expect(bb.visible).toBe(true);
    act(() => bb.press());
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(window.location.hash).toBe("#/users/1"); // closed the sheet, did not navigate
    expect(bb.visible).toBe(true);
    act(() => bb.press());
    expect(window.location.hash).toBe("#/users");
  });

  it("a confirm sheet on a page without back shows the button and hides it on close", async () => {
    render(confirmApp());
    expect(bb.visible).toBe(false);
    await userEvent.click(screen.getByRole("button", { name: "Ask" }));
    await screen.findByRole("dialog", { name: "Ban Ada" });
    expect(bb.visible).toBe(true);
    act(() => bb.press());
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(bb.visible).toBe(false);
  });

  it("uses the phone chrome inside Telegram even on a wide window", () => {
    Object.defineProperty(window, "innerWidth", { value: 1400, configurable: true });
    render(app());
    expect(screen.getByRole("button", { name: "More" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Collapse sidebar" })).toBeNull();
  });
});
