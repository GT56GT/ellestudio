import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MotionGlobalConfig } from "framer-motion";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider, useToast } from "./Toast";

function Trigger() {
  const toast = useToast();
  return (
    <>
      <button onClick={() => toast("Bonus given")}>ok</button>
      <button onClick={() => toast("Couldn't ban", "error")}>bad</button>
      <button onClick={() => toast("Saved", "info")}>info</button>
    </>
  );
}

const setup = () =>
  render(
    <ToastProvider>
      <Trigger />
    </ToastProvider>,
  );

// Animations jump to their end, so an exit finishes as soon as it starts.
beforeEach(() => {
  MotionGlobalConfig.skipAnimations = true;
});
afterEach(() => {
  MotionGlobalConfig.skipAnimations = false;
  vi.useRealTimers();
  cleanup();
});

describe("useToast", () => {
  it("announces a success message politely", () => {
    setup();
    fireEvent.click(screen.getByText("ok"));
    const el = screen.getByText("Bonus given");
    expect(el.closest('[role="status"]')).toBeTruthy();
  });

  it("announces an error assertively", () => {
    setup();
    fireEvent.click(screen.getByText("bad"));
    expect(screen.getByText("Couldn't ban").closest('[role="alert"]')).toBeTruthy();
  });

  it("is a no-op outside the provider", () => {
    render(<Trigger />);
    fireEvent.click(screen.getByText("ok"));
    expect(screen.queryByText("Bonus given")).toBeNull();
  });

  const pass = (ms: number) => act(async () => void vi.advanceTimersByTime(ms));

  it("goes away on its own, and an error stays longer than a success", async () => {
    vi.useFakeTimers();
    setup();
    fireEvent.click(screen.getByText("ok"));
    await pass(3900);
    expect(screen.queryByText("Bonus given")).toBeTruthy();
    await pass(200);
    expect(screen.queryByText("Bonus given")).toBeNull();
    fireEvent.click(screen.getByText("bad"));
    await pass(7900);
    expect(screen.queryByText("Couldn't ban")).toBeTruthy();
    await pass(200);
    expect(screen.queryByText("Couldn't ban")).toBeNull();
  });

  it("shows the newest message in place of the last, and can be dismissed", async () => {
    setup();
    fireEvent.click(screen.getByText("ok"));
    fireEvent.click(screen.getByText("info"));
    expect(screen.getByText("Saved")).toBeTruthy();
    await waitFor(() => expect(screen.queryByText("Bonus given")).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Dismiss notification" }));
    await waitFor(() => expect(screen.queryByText("Saved")).toBeNull());
  });

  it("a dismissed toast, even one a finger left 'hovered', does not freeze the next one", async () => {
    vi.useFakeTimers();
    setup();
    fireEvent.click(screen.getByText("ok"));
    // A tap sends mouseenter and never mouseleave; then Dismiss unmounts the toast.
    fireEvent.mouseEnter(screen.getByText("Bonus given"));
    fireEvent.click(screen.getByRole("button", { name: "Dismiss notification" }));
    await pass(100);
    expect(screen.queryByText("Bonus given")).toBeNull();
    fireEvent.click(screen.getByText("info"));
    expect(screen.getByText("Saved")).toBeTruthy();
    await pass(4100);
    expect(screen.queryByText("Saved")).toBeNull();
  });
});
