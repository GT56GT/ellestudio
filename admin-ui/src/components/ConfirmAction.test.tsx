import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let shell: "desktop" | "mobile" = "desktop";
vi.mock("@/app/useShell", () => ({ useShell: () => shell }));

const post = vi.fn();
vi.mock("@/lib/api", async () => ({
  ...(await vi.importActual<typeof import("@/lib/api")>("@/lib/api")),
  post: (...args: unknown[]) => post(...args),
}));

const haptic = vi.fn();
vi.mock("@/lib/telegram", async () => ({
  ...(await vi.importActual<typeof import("@/lib/telegram")>("@/lib/telegram")),
  isTelegram: () => false,
  haptic: (...args: unknown[]) => haptic(...args),
}));

import { ApiError } from "@/lib/api";
import { ConfirmAction, type ConfirmActionProps } from "./ConfirmAction";

function setup(props: Partial<ConfirmActionProps<{ ok: boolean }>> = {}) {
  const onDone = vi.fn();
  const onClose = vi.fn();
  render(
    <ConfirmAction<{ ok: boolean }>
      title="Give a bonus"
      summary="Adds 5 readings to Ada."
      confirmLabel="Give bonus"
      path="/api/users/1/bonus"
      onDone={onDone}
      onClose={onClose}
      {...props}
    />,
  );
  return { onDone, onClose };
}

const reasonBox = () => screen.getByLabelText("Reason");
const type = (text: string) => fireEvent.change(reasonBox(), { target: { value: text } });

beforeEach(() => {
  post.mockReset();
  haptic.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

describe.each(["desktop", "mobile"] as const)("ConfirmAction on the %s shell", (which) => {
  beforeEach(() => {
    shell = which;
  });

  it("shows the title and summary in a dialog", async () => {
    setup();
    expect(await screen.findByRole("dialog", { name: "Give a bonus" })).toBeTruthy();
    expect(screen.getByText("Adds 5 readings to Ada.")).toBeTruthy();
  });

  it("keeps confirm disabled until the reason has 3 characters", async () => {
    setup();
    const confirm = (await screen.findByRole("button", { name: "Give bonus" })) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    type("ab");
    expect(confirm.disabled).toBe(true);
    type("  ab  ");
    expect(confirm.disabled).toBe(true);
    type("abc");
    expect(confirm.disabled).toBe(false);
  });

  it("stays disabled while blocked, and says why", async () => {
    setup({ blocked: "Pick an amount" });
    await screen.findByRole("dialog");
    type("a good reason");
    const confirm = screen.getByRole("button", { name: "Give bonus" }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    expect(confirm.title).toBe("Pick an amount");
    // Visible beside the confirm, not only in a tooltip that touch never shows.
    const why = screen.getByText("Pick an amount");
    expect(why.className).not.toContain("sr-only");
    expect(confirm.getAttribute("aria-describedby")).toBe(why.id);
  });

  it("says in words why a danger confirm is not ready yet", async () => {
    setup({ danger: true, blocked: "Pick an amount" });
    await screen.findByRole("dialog");
    type("a good reason");
    expect(screen.getByText("Pick an amount")).toBeTruthy();
  });

  it("shows that a reason is missing, and drops the note once there is one", async () => {
    setup();
    await screen.findByRole("dialog");
    expect(screen.getByText("Add a reason first")).toBeTruthy();
    type("a good reason");
    expect(screen.queryByText("Add a reason first")).toBeNull();
  });

  it("posts the reason with body and fields, then reports the result", async () => {
    post.mockResolvedValue({ ok: true });
    const { onDone } = setup({ body: { amount: 5 }, fields: { kind: "bonus" } });
    await screen.findByRole("dialog");
    type("  helped with a bug  ");
    fireEvent.click(screen.getByRole("button", { name: "Give bonus" }));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith({ ok: true }));
    expect(post).toHaveBeenCalledWith("/api/users/1/bonus", { amount: 5, kind: "bonus", reason: "helped with a bug" });
    expect(haptic).toHaveBeenCalledWith("success");
  });

  it("shows an API error in an alert, keeps the dialog open and can retry", async () => {
    post.mockRejectedValueOnce(new ApiError(409, "Already given today."));
    const { onDone, onClose } = setup();
    await screen.findByRole("dialog");
    type("a good reason");
    fireEvent.click(screen.getByRole("button", { name: "Give bonus" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Already given today.");
    expect(haptic).toHaveBeenCalledWith("error");
    expect(onDone).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect((screen.getByRole("button", { name: "Give bonus" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("closes from Cancel and from Escape", async () => {
    const { onClose } = setup();
    await screen.findByRole("dialog");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  describe("danger", () => {
    const handle = () => screen.getByRole("slider");

    it("has no plain confirm button, and the handle is disabled until there is a reason", async () => {
      setup({ danger: true, confirmLabel: "Ban Ada" });
      await screen.findByRole("dialog");
      expect(screen.queryByRole("button", { name: "Ban Ada" })).toBeNull();
      expect(handle().getAttribute("aria-disabled")).toBe("true");
      type("spamming groups");
      expect(handle().getAttribute("aria-disabled")).toBe("false");
    });

    it("confirms from keyboard: hold Enter for 600 ms on the focused handle", async () => {
      post.mockResolvedValue({ ok: true });
      const { onDone } = setup({ danger: true, confirmLabel: "Ban Ada" });
      await screen.findByRole("dialog");
      type("spamming groups");
      vi.useFakeTimers();
      act(() => handle().focus());
      fireEvent.keyDown(handle(), { key: "Enter" });
      await act(async () => {
        vi.advanceTimersByTime(599);
      });
      expect(post).not.toHaveBeenCalled();
      await act(async () => {
        vi.advanceTimersByTime(1);
      });
      expect(post).toHaveBeenCalledWith("/api/users/1/bonus", { reason: "spamming groups" });
      vi.useRealTimers();
      await waitFor(() => expect(onDone).toHaveBeenCalledWith({ ok: true }));
      expect(haptic).toHaveBeenCalledWith("light");
    });

    it("does not confirm when Enter is released early, and ignores key repeats", async () => {
      setup({ danger: true });
      await screen.findByRole("dialog");
      type("spamming groups");
      vi.useFakeTimers();
      act(() => handle().focus());
      fireEvent.keyDown(handle(), { key: "Enter" });
      await act(async () => {
        vi.advanceTimersByTime(300);
      });
      fireEvent.keyDown(handle(), { key: "Enter", repeat: true });
      fireEvent.keyUp(handle(), { key: "Enter" });
      await act(async () => {
        vi.advanceTimersByTime(2000);
      });
      expect(post).not.toHaveBeenCalled();
    });

    it("also offers a screen-reader Confirm button that works in one press", async () => {
      post.mockResolvedValue({ ok: true });
      const { onDone } = setup({ danger: true });
      await screen.findByRole("dialog");
      const sr = screen.getByRole("button", { name: "Confirm" }) as HTMLButtonElement;
      // Hidden until focused, then a visible button with a ring (WCAG 2.4.7).
      expect(sr.className).toContain("sr-only");
      expect(sr.className).toContain("focus:not-sr-only");
      expect(sr.className).toContain("focus:ring-2");
      expect(sr.disabled).toBe(true);
      type("spamming groups");
      expect(sr.disabled).toBe(false);
      fireEvent.click(sr);
      await waitFor(() => expect(onDone).toHaveBeenCalledWith({ ok: true }));
    });

    it("resets the handle and shows the error when the request fails", async () => {
      post.mockRejectedValueOnce(new ApiError(500, "Server said no."));
      setup({ danger: true });
      await screen.findByRole("dialog");
      type("spamming groups");
      fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
      expect((await screen.findByRole("alert")).textContent).toContain("Server said no.");
      await waitFor(() => expect(handle().getAttribute("aria-valuenow")).toBe("0"));
    });
  });

  it("sends once when confirm fires twice before the dialog has re-rendered", async () => {
    post.mockReturnValue(new Promise(() => {}));
    setup();
    type("Good reason");
    const confirm = screen.getByRole("button", { name: "Give bonus" });
    act(() => {
      confirm.click();
      confirm.click();
    });
    expect(post).toHaveBeenCalledTimes(1);
  });

  it("lets the admin try again after an error", async () => {
    post.mockRejectedValueOnce(new ApiError(400, "Check the numbers.")).mockResolvedValueOnce({ ok: true });
    const { onDone } = setup();
    type("Good reason");
    fireEvent.click(screen.getByRole("button", { name: "Give bonus" }));
    await screen.findByText("Check the numbers.");
    fireEvent.click(screen.getByRole("button", { name: "Give bonus" }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(post).toHaveBeenCalledTimes(2);
  });
});
