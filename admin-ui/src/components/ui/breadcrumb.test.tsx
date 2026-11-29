import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const motion = vi.hoisted(() => ({ reduce: false }));
vi.mock("framer-motion", async () => ({
  ...(await vi.importActual<typeof import("framer-motion")>("framer-motion")),
  useReducedMotion: () => motion.reduce,
}));

import { Breadcrumb } from "./breadcrumb";

const items = ["Home", "Users", "Groups", "Voices", "Settings", "User 42"].map((label, i) => ({ label, href: i < 5 ? `#/${i}` : undefined }));

afterEach(() => {
  cleanup();
  motion.reduce = false;
});

async function reveal() {
  render(<Breadcrumb items={items} maxItems={4} />);
  await userEvent.click(screen.getByRole("button", { name: "Show hidden pages" }));
  return screen.getByRole("link", { name: "Users" }).closest("li")!;
}

describe("Breadcrumb", () => {
  it("slides revealed crumbs in", async () => {
    const li = await reveal();
    expect(li.getAttribute("style") ?? "").toMatch(/translateX\(-6px\)|opacity: 0/);
  });

  it("with reduced motion: revealed crumbs appear in place, with no slide", async () => {
    motion.reduce = true;
    const li = await reveal();
    const style = li.getAttribute("style") ?? "";
    expect(style).not.toMatch(/translateX\(-6px\)/);
    expect(style).not.toMatch(/opacity: 0/);
  });
});
