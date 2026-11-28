import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cn } from "./cn";

const script = join(process.cwd(), "scripts/check-tokens.mjs");

function run(root: string) {
  return spawnSync("node", [script, root], { encoding: "utf8" });
}

function fixture(relPath: string, body: string) {
  const root = mkdtempSync(join(tmpdir(), "tokens-"));
  const file = join(root, relPath);
  mkdirSync(join(file, ".."), { recursive: true });
  writeFileSync(file, body);
  return { root, file };
}

describe("cn", () => {
  it("lets the later Tailwind utility win", () => {
    expect(cn("p-2", "p-4")).toBe("p-4");
  });
  it("drops falsy values", () => {
    expect(cn("a", false && "b", undefined, "c")).toBe("a c");
  });
});

describe("check-tokens", () => {
  it("fails on arbitrary values in feature code", () => {
    const { root } = fixture("src/features/x/A.tsx", `export const A = () => <div className="p-[13px]" />;\n`);
    const r = run(root);
    expect(r.status).toBe(1);
    expect(r.stdout).toContain("A.tsx:1");
  });
  it("fails on inline styles and hex colours", () => {
    const a = fixture("src/app/B.tsx", `export const B = () => <div style={{ top: 1 }} />;\n`);
    expect(run(a.root).status).toBe(1);
    const b = fixture("src/components/C.tsx", `const c = "#fff";\n`);
    expect(run(b.root).status).toBe(1);
  });
  it("allows the ui, styles and charts folders and legacy code", () => {
    const body = `export const A = () => <div className="p-[13px]" style={{ top: 1 }} data-c="#abcdef" />;\n`;
    for (const p of ["src/components/ui/A.tsx", "src/styles/a.ts", "src/features/x/charts/A.tsx", "src/pages/A.tsx"]) {
      expect(run(fixture(p, body).root).status).toBe(0);
    }
  });
});
