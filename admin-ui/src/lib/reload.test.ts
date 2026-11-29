import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RELOAD_KEY, reloadOnceOnPreloadError } from "./reload";

function preloadError() {
  window.dispatchEvent(new Event("vite:preloadError", { cancelable: true }));
}

let stop: () => void = () => {};
beforeEach(() => sessionStorage.clear());
afterEach(() => {
  stop();
  vi.restoreAllMocks();
  sessionStorage.clear();
});

describe("reloadOnceOnPreloadError", () => {
  it("reloads when a chunk fails to load after a deploy", () => {
    const reload = vi.fn();
    stop = reloadOnceOnPreloadError(reload);
    preloadError();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem(RELOAD_KEY)).not.toBeNull();
  });

  it("reloads only once, so a chunk that is really gone cannot loop", () => {
    const reload = vi.fn();
    stop = reloadOnceOnPreloadError(reload);
    preloadError();
    preloadError();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("does not reload again after the reload it already did (a new page load, same tab)", () => {
    sessionStorage.setItem(RELOAD_KEY, "1");
    const reload = vi.fn();
    stop = reloadOnceOnPreloadError(reload);
    preloadError();
    expect(reload).not.toHaveBeenCalled();
  });

  it("does not reload when sessionStorage is unavailable, and does not throw", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    const reload = vi.fn();
    stop = reloadOnceOnPreloadError(reload);
    expect(() => preloadError()).not.toThrow();
    expect(reload).not.toHaveBeenCalled();
  });

  it("leaves the error to the boundary: it never cancels the event", () => {
    stop = reloadOnceOnPreloadError(vi.fn());
    const e = new Event("vite:preloadError", { cancelable: true });
    window.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(false);
  });
});
