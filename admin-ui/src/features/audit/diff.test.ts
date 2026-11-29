import { describe, expect, it } from "vitest";
import { diffLines, hasDiff } from "./diff";

describe("diffLines", () => {
  it("shows a changed number as one removed and one added line", () => {
    expect(diffLines(100, 600)).toEqual([
      { kind: "removed", text: "100" },
      { kind: "added", text: "600" },
    ]);
  });

  it("lists only the fields that changed, by path", () => {
    const lines = diffLines({ user_chars: 5000, groups: { daily: 10, max: 4 } }, { user_chars: 6000, groups: { daily: 10, max: 5 } });
    expect(lines).toEqual([
      { kind: "removed", text: "user_chars: 5000" },
      { kind: "added", text: "user_chars: 6000" },
      { kind: "removed", text: "groups.max: 4" },
      { kind: "added", text: "groups.max: 5" },
    ]);
  });

  it("shows a field that appeared or went away", () => {
    expect(diffLines({ a: 1 }, { a: 1, b: "x" })).toEqual([{ kind: "added", text: 'b: "x"' }]);
    expect(diffLines({ a: 1, b: 2 }, { a: 1 })).toEqual([{ kind: "removed", text: "b: 2" }]);
  });

  it("reads arrays by index and treats null as a value", () => {
    expect(diffLines({ ids: [1, 2] }, { ids: [1, 3] })).toEqual([
      { kind: "removed", text: "ids[1]: 2" },
      { kind: "added", text: "ids[1]: 3" },
    ]);
    expect(diffLines(null, { a: 1 })).toEqual([
      { kind: "removed", text: "null" },
      { kind: "added", text: "a: 1" },
    ]);
  });

  it("is empty when nothing changed", () => {
    expect(diffLines({ a: 1 }, { a: 1 })).toEqual([]);
  });
});

describe("hasDiff", () => {
  it("is true only when the detail holds both a before and an after", () => {
    expect(hasDiff({ before: 1, after: 2 })).toBe(true);
    expect(hasDiff({ before: 1 })).toBe(false);
    expect(hasDiff({ after: 2 })).toBe(false);
    expect(hasDiff({ reason: "x" })).toBe(false);
    expect(hasDiff(null)).toBe(false);
  });
});
