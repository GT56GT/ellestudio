import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const tg = vi.hoisted(() => ({ inside: false }));
vi.mock("@/lib/telegram", () => ({ isTelegram: () => tg.inside }));

import { useShell } from "./useShell";

function resize(width: number) {
  act(() => {
    Object.defineProperty(window, "innerWidth", { value: width, configurable: true });
    window.dispatchEvent(new Event("resize"));
  });
}

afterEach(() => {
  tg.inside = false;
});

describe("useShell", () => {
  it("picks desktop, tablet and mobile by width", () => {
    resize(1400);
    const { result } = renderHook(() => useShell());
    expect(result.current).toBe("desktop");
    resize(900);
    expect(result.current).toBe("tablet");
    resize(375);
    expect(result.current).toBe("mobile");
  });

  it("uses the edges 1024 and 768 as the lower bound of desktop and tablet", () => {
    resize(1024);
    const { result } = renderHook(() => useShell());
    expect(result.current).toBe("desktop");
    resize(1023);
    expect(result.current).toBe("tablet");
    resize(768);
    expect(result.current).toBe("tablet");
    resize(767);
    expect(result.current).toBe("mobile");
  });

  it("is always mobile inside Telegram, even on a wide window", () => {
    tg.inside = true;
    resize(1400);
    const { result } = renderHook(() => useShell());
    expect(result.current).toBe("mobile");
  });
});
