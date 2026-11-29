import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/telegram", () => ({
  launchData: () => null,
  loadTelegram: () => Promise.resolve(null),
  isTelegram: () => false,
  useBackButton: () => {},
}));
vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return {
    ...actual,
    get: vi.fn(async (path: string) => {
      if (path === "/api/me") return { admin: { id: 1, name: "Ada" }, admin_ids: [1], expires_at: "" };
      if (path === "/api/auth/config") return { bot_username: "ellie_bot" };
      return { bot: null, bot_online: false };
    }),
  };
});

// A screen with an unsent draft: a typed value in an input and a bit of component state.
const probe = vi.hoisted(() => ({ mounts: 0 }));
vi.mock("@/features/announcements/AnnouncementsPage", async () => {
  const { Page } = await import("@/components/Page");
  function AnnouncementsPage() {
    const [count, setCount] = useState(0);
    useEffect(() => {
      probe.mounts++;
    }, []);
    return (
      <Page title="Announcements">
        <label>
          Message
          <input />
        </label>
        <button type="button" onClick={() => setCount((c) => c + 1)}>
          Pressed {count}
        </button>
      </Page>
    );
  }
  return { AnnouncementsPage };
});

import { App } from "./App";

function resize(width: number) {
  act(() => {
    Object.defineProperty(window, "innerWidth", { value: width, configurable: true });
    window.dispatchEvent(new Event("resize"));
  });
}

afterEach(cleanup);
beforeEach(() => {
  probe.mounts = 0;
  window.location.hash = "#/broadcasts";
});

describe("crossing the phone breakpoint", () => {
  it("keeps the page mounted, with its typed draft and its state, from 1400 to 375 and back", async () => {
    resize(1400);
    render(
      <QueryClientProvider client={new QueryClient()}>
        <App />
      </QueryClientProvider>,
    );
    const input = await screen.findByRole("textbox", { name: "Message" });
    await userEvent.type(input, "Hello everyone");
    await userEvent.click(screen.getByRole("button", { name: "Pressed 0" }));
    expect(screen.getByRole("button", { name: "Collapse sidebar" })).toBeTruthy(); // desktop chrome
    expect(probe.mounts).toBe(1);

    resize(375);
    expect(screen.getByRole("button", { name: "More" })).toBeTruthy(); // phone chrome: the dock
    expect(screen.queryByRole("button", { name: "Collapse sidebar" })).toBeNull();
    expect(screen.getByRole("textbox", { name: "Message" })).toBe(input);

    resize(1400);
    expect(screen.queryByRole("button", { name: "More" })).toBeNull();
    const after = screen.getByRole("textbox", { name: "Message" }) as HTMLInputElement;
    expect(after).toBe(input);
    expect(after.value).toBe("Hello everyone");
    expect(screen.getByRole("button", { name: "Pressed 1" })).toBeTruthy();
    expect(probe.mounts).toBe(1);
  });
});
