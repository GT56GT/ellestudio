import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PullToRefresh } from "./pull-to-refresh";

afterEach(() => {
  cleanup();
  Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
});

function setup(props: { disabled?: boolean } = {}) {
  const onRefresh = vi.fn(async () => {});
  render(
    <PullToRefresh onRefresh={onRefresh} {...props}>
      <p>Content</p>
    </PullToRefresh>,
  );
  return { onRefresh, target: screen.getByText("Content") };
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
});
