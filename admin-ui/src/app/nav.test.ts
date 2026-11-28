import { describe, expect, it } from "vitest";
import { isKnownPath } from "./nav";

describe("isKnownPath", () => {
  it("accepts every section and a user's page", () => {
    for (const p of ["/", "/users", "/groups", "/voices", "/broadcasts", "/settings", "/audit", "/sessions", "/users/42", "/users/-100"]) {
      expect(isKnownPath(p), p).toBe(true);
    }
  });
  it("rejects anything else", () => {
    for (const p of ["/nope", "/users/abc", "/users/42/extra", "/settings/x", "/groupsx"]) {
      expect(isKnownPath(p), p).toBe(false);
    }
  });
});
