import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Suspense, lazy, useState, type ComponentType } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UpdateBoundary } from "./UpdateBoundary";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// What App does: a lazy screen inside Suspense, inside the boundary. After a deploy the old
// chunk is gone, so the dynamic import rejects.
function rejectingScreen() {
  return lazy<ComponentType>(() => Promise.reject(new TypeError("Failed to fetch dynamically imported module")));
}

describe("UpdateBoundary", () => {
  it("catches a rejected lazy import and offers a reload instead of a blank page", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const reload = vi.fn();
    const Screen = rejectingScreen();
    render(
      <UpdateBoundary resetKey="/users" onReload={reload}>
        <Suspense fallback={<p>Loading</p>}>
          <Screen />
        </Suspense>
      </UpdateBoundary>,
    );
    expect(await screen.findByText("Ellie's panel was updated. Reload to continue.")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Reload" }));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("renders its children when nothing fails", () => {
    render(
      <UpdateBoundary resetKey="/">
        <p>Overview</p>
      </UpdateBoundary>,
    );
    expect(screen.getByText("Overview")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Reload" })).toBeNull();
  });

  it("clears the message when the route changes", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const Broken = rejectingScreen();
    let goTo!: (path: string) => void;
    function Harness() {
      const [path, setPath] = useState("/users");
      goTo = setPath;
      return (
        <UpdateBoundary resetKey={path}>
          <Suspense fallback={<p>Loading</p>}>{path === "/users" ? <Broken /> : <p>Groups</p>}</Suspense>
        </UpdateBoundary>
      );
    }
    render(<Harness />);
    await screen.findByRole("button", { name: "Reload" });
    act(() => goTo("/groups"));
    expect(screen.getByText("Groups")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Reload" })).toBeNull();
  });
});
