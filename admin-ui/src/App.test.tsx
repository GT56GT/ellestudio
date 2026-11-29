import { render, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

let release!: () => void;
const gate = new Promise<null>((r) => (release = () => r(null)));

vi.mock("@/lib/telegram", () => ({
  launchData: () => "query_id=AA",
  loadTelegram: () => gate,
  isTelegram: () => true,
  useBackButton: () => {},
}));
vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return {
    ...actual,
    signInWithTelegramApp: vi.fn().mockResolvedValue(undefined),
    get: vi.fn().mockRejectedValue(new actual.ApiError(401, "no")),
  };
});

import { App } from "./App";

describe("App launch", () => {
  it("clears the launch hash only after the Telegram loader resolves", async () => {
    const spy = vi.spyOn(window.history, "replaceState");
    render(<App />);
    await new Promise((r) => setTimeout(r, 20));
    expect(spy).not.toHaveBeenCalled();
    release();
    await waitFor(() => expect(spy).toHaveBeenCalled());
  });
});
