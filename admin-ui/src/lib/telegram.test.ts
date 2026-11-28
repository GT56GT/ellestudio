import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { haptic, isTelegram, launchData, useBackButton, useMainButton } from "./telegram";

type Handler = () => void;

function fakeWebApp() {
  const handlers = new Map<string, Handler>();
  const button = () => ({
    show: vi.fn(),
    hide: vi.fn(),
    enable: vi.fn(),
    disable: vi.fn(),
    setText: vi.fn(),
    onClick: vi.fn((fn: Handler) => handlers.set("click", fn)),
    offClick: vi.fn(),
  });
  return {
    handlers,
    BackButton: button(),
    MainButton: button(),
    HapticFeedback: { notificationOccurred: vi.fn(), impactOccurred: vi.fn() },
    ready: vi.fn(),
    expand: vi.fn(),
    onEvent: vi.fn(),
  };
}

function install() {
  const app = fakeWebApp();
  (window as unknown as { Telegram: unknown }).Telegram = { WebApp: app };
  return app;
}

beforeEach(() => {
  window.location.hash = "";
});

afterEach(() => {
  delete (window as unknown as { Telegram?: unknown }).Telegram;
  window.location.hash = "";
});

describe("launchData / isTelegram", () => {
  it("returns the tgWebAppData hash param", () => {
    window.location.hash = "#tgWebAppData=query_id%3DAA%26user%3D1&tgWebAppVersion=8";
    expect(launchData()).toBe("query_id=AA&user=1");
    expect(isTelegram()).toBe(true);
  });

  it("is null and false outside Telegram", async () => {
    vi.resetModules();
    const fresh = await import("./telegram");
    expect(fresh.launchData()).toBeNull();
    expect(fresh.isTelegram()).toBe(false);
  });
});

describe("useBackButton", () => {
  it("shows the button, calls the handler on click, hides on unmount", () => {
    const app = install();
    const fn = vi.fn();
    const { unmount } = renderHook(() => useBackButton(fn));
    expect(app.BackButton.show).toHaveBeenCalled();
    const registered = app.BackButton.onClick.mock.calls[0][0] as Handler;
    registered();
    expect(fn).toHaveBeenCalledTimes(1);
    unmount();
    expect(app.BackButton.offClick).toHaveBeenCalledWith(registered);
    expect(app.BackButton.hide).toHaveBeenCalled();
  });

  it("hides the button when given null", () => {
    const app = install();
    renderHook(() => useBackButton(null));
    expect(app.BackButton.hide).toHaveBeenCalled();
    expect(app.BackButton.show).not.toHaveBeenCalled();
  });

  it("does nothing outside Telegram", () => {
    expect(() => renderHook(() => useBackButton(() => {})).unmount()).not.toThrow();
  });
});

describe("useMainButton", () => {
  it("hides the button for null", () => {
    const app = install();
    renderHook(() => useMainButton(null));
    expect(app.MainButton.hide).toHaveBeenCalled();
    expect(app.MainButton.show).not.toHaveBeenCalled();
  });

  it("shows text, wires click, and follows enabled", () => {
    const app = install();
    const onClick = vi.fn();
    const { rerender, unmount } = renderHook(
      ({ enabled }) => useMainButton({ text: "Save", onClick, enabled }),
      { initialProps: { enabled: true } },
    );
    expect(app.MainButton.setText).toHaveBeenCalledWith("Save");
    expect(app.MainButton.show).toHaveBeenCalled();
    expect(app.MainButton.enable).toHaveBeenCalled();
    (app.MainButton.onClick.mock.calls[0][0] as Handler)();
    expect(onClick).toHaveBeenCalledTimes(1);
    rerender({ enabled: false });
    expect(app.MainButton.disable).toHaveBeenCalled();
    unmount();
    expect(app.MainButton.hide).toHaveBeenCalled();
  });
});

describe("haptic", () => {
  it("does nothing outside Telegram", () => {
    expect(() => haptic("success")).not.toThrow();
  });

  it("maps kinds onto the Telegram feedback calls", () => {
    const app = install();
    act(() => {
      haptic("success");
      haptic("error");
      haptic("light");
    });
    expect(app.HapticFeedback.notificationOccurred).toHaveBeenCalledWith("success");
    expect(app.HapticFeedback.notificationOccurred).toHaveBeenCalledWith("error");
    expect(app.HapticFeedback.impactOccurred).toHaveBeenCalledWith("light");
  });
});

describe("isTelegram is sticky", () => {
  it("stays true after the launch hash is cleared", async () => {
    vi.resetModules();
    window.location.hash = "#tgWebAppData=a%3Db";
    const fresh = await import("./telegram");
    expect(fresh.isTelegram()).toBe(true);
    window.location.hash = "";
    expect(fresh.isTelegram()).toBe(true);
  });

  it("is true when the SDK already has initData", async () => {
    vi.resetModules();
    (window as unknown as { Telegram: unknown }).Telegram = { WebApp: { initData: "x" } };
    const fresh = await import("./telegram");
    expect(fresh.isTelegram()).toBe(true);
  });
});

describe("loadTelegram and vertical swipes", () => {
  const inTelegram = () => {
    window.location.hash = "#tgWebAppData=query_id%3DAA";
    return { ...install(), themeParams: {}, colorScheme: "light" as const };
  };
  const load = async (app: object) => {
    (window as unknown as { Telegram: unknown }).Telegram = { WebApp: app };
    vi.resetModules();
    return (await import("./telegram")).loadTelegram();
  };

  it("turns off Telegram's vertical swipe when the method exists", async () => {
    const app = { ...inTelegram(), disableVerticalSwipes: vi.fn(), isVersionAtLeast: vi.fn(() => true) };
    await load(app);
    expect(app.isVersionAtLeast).toHaveBeenCalledWith("7.7");
    expect(app.disableVerticalSwipes).toHaveBeenCalledTimes(1);
  });

  it("does not call it, and does not throw, when the method is missing", async () => {
    const app = inTelegram();
    await expect(load(app)).resolves.toBeTruthy();
    expect(app.ready).toHaveBeenCalled();
  });

  it("does not call it on a version older than 7.7", async () => {
    const app = { ...inTelegram(), disableVerticalSwipes: vi.fn(), isVersionAtLeast: vi.fn(() => false) };
    await load(app);
    expect(app.disableVerticalSwipes).not.toHaveBeenCalled();
  });

  it("calls nothing outside Telegram", async () => {
    window.location.hash = "";
    const app = { ...install(), disableVerticalSwipes: vi.fn() };
    delete (window as unknown as { Telegram?: unknown }).Telegram;
    vi.resetModules();
    await expect((await import("./telegram")).loadTelegram()).resolves.toBeNull();
    expect(app.disableVerticalSwipes).not.toHaveBeenCalled();
  });
});
