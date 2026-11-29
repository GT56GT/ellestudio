import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Meter } from "./Meter";

afterEach(cleanup);

const lit = (tone: string) => document.querySelectorAll(`[data-lit="${tone}"]`).length;

describe("Meter", () => {
  it("has 40 segments and reports its value", () => {
    render(<Meter used={10_000} cap={40_000} unit="characters" />);
    expect(document.querySelectorAll("[data-segment]").length).toBe(40);
    const meter = screen.getByRole("meter");
    expect(meter.getAttribute("aria-valuenow")).toBe("10000");
    expect(meter.getAttribute("aria-valuemax")).toBe("40000");
    expect(meter.getAttribute("aria-label")).toBe("10,000 of 40,000 characters used today");
  });

  it("fills in the brand colour up to 70 %", () => {
    render(<Meter used={28_000} cap={40_000} unit="characters" />); // 70 %: 28 segments
    expect(lit("brand")).toBe(28);
    expect(lit("warning")).toBe(0);
    expect(lit("danger")).toBe(0);
  });

  it("turns warning past 70 % and danger past 90 %", () => {
    render(<Meter used={38_000} cap={40_000} unit="characters" />); // 95 %: 38 segments
    expect(lit("brand")).toBe(28);
    expect(lit("warning")).toBe(8); // segments 29 to 36
    expect(lit("danger")).toBe(2); // segments 37 and 38
  });

  it("fills every segment at the cap and never past it", () => {
    render(<Meter used={90_000} cap={40_000} unit="characters" />);
    expect(lit("brand") + lit("warning") + lit("danger")).toBe(40);
    expect(lit("danger")).toBe(4);
  });

  it("lights nothing when nothing is used", () => {
    render(<Meter used={0} cap={40_000} unit="characters" />);
    expect(document.querySelectorAll("[data-lit]").length).toBe(0);
  });
});
