import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SignIn } from "./SignIn";

afterEach(cleanup);

describe("SignIn", () => {
  it("renders Telegram's login widget with the redirect URL for this origin", () => {
    const { container } = render(<SignIn botUsername="ellie_bot" error={null} />);
    const script = container.querySelector("script[data-telegram-login]") as HTMLScriptElement;
    expect(script).not.toBeNull();
    expect(script.src).toBe("https://telegram.org/js/telegram-widget.js?22");
    expect(script.dataset.telegramLogin).toBe("ellie_bot");
    expect(script.dataset.authUrl).toBe(`${window.location.origin}/api/auth/telegram`);
    expect(script.dataset.size).toBe("large");
  });

  it("waits for the bot name before adding the widget", () => {
    const { container } = render(<SignIn botUsername="" error={null} />);
    expect(container.querySelector("script")).toBeNull();
  });

  it("shows the not-admin message", () => {
    render(<SignIn botUsername="ellie_bot" error="not-admin" />);
    expect(screen.getByRole("alert").textContent).toContain("That Telegram account isn't a studio admin.");
  });

  it("falls back to the failed message for an unknown error", () => {
    render(<SignIn botUsername="ellie_bot" error="whatever" />);
    expect(screen.getByRole("alert").textContent).toContain("Telegram's sign-in didn't go through.");
  });

  it("shows no alert without an error, and points phone users at Telegram", () => {
    render(<SignIn botUsername="ellie_bot" error={null} />);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText(/send \/admin/)).toBeTruthy();
  });
});
