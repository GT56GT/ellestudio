import { describe, expect, it } from "vitest";
import { people } from "./format";

describe("people", () => {
  it("says person for one and people for every other count", () => {
    expect(people(1)).toBe("1 person");
    expect(people(0)).toBe("0 people");
    expect(people(2)).toBe("2 people");
  });
  it("groups the thousands", () => {
    expect(people(14210)).toBe("14,210 people");
  });
});
