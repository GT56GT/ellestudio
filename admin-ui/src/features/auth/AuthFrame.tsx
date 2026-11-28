import type { ReactNode } from "react";

// The full-page backdrop for everything shown before the panel opens: sign-in, the wait for
// Telegram, and a start-up failure.
export function AuthFrame({ children }: { children: ReactNode }) {
  return <main className="grid min-h-dvh place-items-center bg-page p-4">{children}</main>;
}

// What a Telegram launch shows while it signs in on its own. Outside Telegram the wait is
// the plain loading state.
export function SigningIn() {
  return (
    <p role="status" className="text-base text-muted">
      Signing you in…
    </p>
  );
}
