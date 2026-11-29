import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AnimatedTabs } from "./animated-tabs";

describe("AnimatedTabs", () => {
  it("points aria-controls only at the panel that is rendered", () => {
    render(
      <AnimatedTabs
        label="Limits"
        tabs={[
          { id: "a", label: "First", content: <p>One</p> },
          { id: "b", label: "Second", content: <p>Two</p> },
        ]}
      />,
    );
    const [first, second] = screen.getAllByRole("tab");
    const panel = screen.getByRole("tabpanel");
    expect(first.getAttribute("aria-controls")).toBe(panel.id);
    expect(second.hasAttribute("aria-controls")).toBe(false);
  });
});
