import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/telegram", () => ({
  launchData: () => "query_id=AA",
  loadTelegram: () => new Promise(() => {}), // telegram.org never answers
  isTelegram: () => true,
  useBackButton: () => {},
}));
const signIn = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return { ...actual, signInWithTelegramApp: signIn, get: vi.fn().mockRejectedValue(new actual.ApiError(401, "no")) };
});

import { App } from "./App";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("App launch with a hanging Telegram script", () => {
  it("still clears the hash and signs in once the wait runs out", async () => {
    const spy = vi.spyOn(window.history, "replaceState");
    render(<App />);
    expect(screen.getByRole("status").textContent).toBe("Signing you in…");
    await vi.advanceTimersByTimeAsync(3900);
    expect(spy).not.toHaveBeenCalled();
    expect(signIn).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(spy).toHaveBeenCalled();
    expect(signIn).toHaveBeenCalledWith("query_id=AA");
  });
});
