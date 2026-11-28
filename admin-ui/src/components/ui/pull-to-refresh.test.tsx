import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const motion = vi.hoisted(() => ({ reduce: false }));
vi.mock("framer-motion", async (orig) => ({ ...(await orig<typeof import("framer-motion")>()), useReducedMotion: () => motion.reduce }));
import { PullToRefresh } from "./pull-to-refresh";

afterEach(() => {
  cleanup();
  motion.reduce = false;
  Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
});

function setup(props: { disabled?: boolean } = {}) {
  const onRefresh = vi.fn(async () => {});
  const { container } = render(
    <PullToRefresh onRefresh={onRefresh} {...props}>
      <p>Content</p>
      <svg role="img" aria-label="chart" data-testid="chart" />
    </PullToRefresh>,
  );
  return { onRefresh, target: screen.getByText("Content"), root: container.firstElementChild as HTMLElement };
}

const drag = (target: HTMLElement, to: number) => {
  fireEvent.pointerDown(target, { clientX: 100, clientY: 0, pointerType: "mouse" });
  fireEvent.pointerMove(window, { clientX: 100, clientY: to, pointerType: "mouse" });
  fireEvent.pointerUp(window, { pointerType: "mouse" });
};

describe("PullToRefresh", () => {
  it("refreshes after a long pull from the top", async () => {
    const { onRefresh, target } = setup();
    drag(target, 400);
    await vi.waitFor(() => expect(onRefresh).toHaveBeenCalledTimes(1));
  });

  it("does nothing after a short pull", () => {
    const { onRefresh, target } = setup();
    drag(target, 40);
    expect(onRefresh).not.toHaveBeenCalled();
  });

  it("does nothing when the page is scrolled down", () => {
    Object.defineProperty(window, "scrollY", { value: 120, configurable: true });
    const { onRefresh, target } = setup();
    drag(target, 400);
    expect(onRefresh).not.toHaveBeenCalled();
  });

  it("does nothing when disabled", () => {
    const { onRefresh, target } = setup({ disabled: true });
    drag(target, 400);
    expect(onRefresh).not.toHaveBeenCalled();
  });

  it("always has a plain Refresh button", async () => {
    const { onRefresh } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await vi.waitFor(() => expect(onRefresh).toHaveBeenCalledTimes(1));
  });

  describe("indicator", () => {
    const pulling = (target: HTMLElement) => {
      fireEvent.pointerDown(target, { clientX: 100, clientY: 0, pointerType: "mouse" });
      fireEvent.pointerMove(window, { clientX: 100, clientY: 400, pointerType: "mouse" });
    };
    const shown = (root: HTMLElement) => {
      const label = screen.getByText("Release to refresh");
      expect(root.contains(label)).toBe(true);
      expect(label.className).not.toContain("opacity-0");
    };

    it("is visible inside the root while pulling", () => {
      const { target, root } = setup();
      pulling(target);
      shown(root);
      expect(root.querySelector("[data-indicator]")).not.toBeNull();
    });

    it("is visible inside the root under reduced motion, as a row, with the content still", () => {
      motion.reduce = true;
      const { target, root } = setup();
      expect(root.querySelector("[data-indicator]")).toBeNull();
      pulling(target);
      shown(root);
      expect(root.firstElementChild!.hasAttribute("data-indicator")).toBe(true);
    });
  });

  describe("touch", () => {
    const touch = (y: number) => ({ touches: [{ clientX: 100, clientY: y }] });

    it("refreshes after a long pull and stops the page being dragged", async () => {
      const { onRefresh, target } = setup();
      fireEvent.touchStart(target, touch(0));
      const notPrevented = fireEvent.touchMove(target, touch(400));
      expect(notPrevented).toBe(false); // preventDefault was called on a cancelable touchmove
      fireEvent.touchEnd(target);
      await vi.waitFor(() => expect(onRefresh).toHaveBeenCalledTimes(1));
    });

    it("does not refresh, or hold the page, on a short pull or an upward drag", () => {
      const { onRefresh, target } = setup();
      fireEvent.touchStart(target, touch(100));
      expect(fireEvent.touchMove(target, touch(60))).toBe(true); // scrolling up: not ours
      fireEvent.touchEnd(target);
      fireEvent.touchStart(target, touch(0));
      fireEvent.touchMove(target, touch(30));
      fireEvent.touchEnd(target);
      expect(onRefresh).not.toHaveBeenCalled();
    });

    it("ignores a touch that starts on a chart", () => {
      const { onRefresh } = setup();
      const chart = screen.getByTestId("chart");
      fireEvent.touchStart(chart, touch(0));
      expect(fireEvent.touchMove(chart, touch(400))).toBe(true);
      fireEvent.touchEnd(chart);
      expect(onRefresh).not.toHaveBeenCalled();
    });
  });
});
