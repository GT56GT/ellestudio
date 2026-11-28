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
  it("keeps the hero type size beside a text colour", () => {
    expect(cn("text-hero font-title text-fg")).toBe("text-hero font-title text-fg");
    expect(cn("text-lg", "text-hero")).toBe("text-hero");
  });
  it("drops falsy values", () => {
    expect(cn("a", false && "b", undefined, "c")).toBe("a c");
  });
});

describe("check-tokens", () => {
  const feature = (body: string) => fixture("src/features/x/A.tsx", body);
  const bad = (body: string, line = 1) => {
    const r = run(feature(body).root);
    expect(r.status).toBe(1);
    expect(r.stdout).toContain(`A.tsx:${line}:`);
  };
  const ok = (body: string) => expect(run(feature(body).root).status).toBe(0);

  it("fails on arbitrary values in className", () => bad(`export const A = () => <div className="p-[13px]" />;\n`));
  it("fails on arbitrary values in cva and cn", () => {
    bad(`const v = cva("w-[3px]", { variants: {} });\n`);
    bad(`const c = cn("a", cond && 'h-[2rem]');\n`);
  });
  it("fails on multi-line class strings and reports the right line", () =>
    bad(`export const A = () => (\n  <div\n    className={cn(\n      "flex",\n      "gap-[7px]",\n    )}\n  />\n);\n`, 5));
  it("fails on template literals with interpolation", () => {
    bad("const c = `a ${x} p-[3px]`;\n");
    bad("const c = `a\n  ${x}\n  p-[3px]`;\n", 3);
  });
  it("fails on inline styles and hex colours in strings", () => {
    bad(`export const B = () => <div style={{ top: 1 }} />;\n`);
    bad(`const c = "#fff";\n`);
    bad("const c = `color: #abcdef`;\n");
  });
  it("ignores hex colours and arbitrary values in comments", () =>
    ok(`// see #123 and p-[3px]\n/* #fff\n   w-[2px] */\nconst a = "ok"; // #abc\n`));
  it("does not flag ordinary strings, brackets or indexing", () =>
    ok(`const a = arr[0]; const b = "grid-cols-2"; const u = "http://x.test/y";\n`));
  it("allows the ui, styles and charts folders", () => {
    const body = `export const A = () => <div className="p-[13px]" style={{ top: 1 }} data-c="#abcdef" />;\n`;
    for (const p of ["src/components/ui/A.tsx", "src/styles/a.ts", "src/features/x/charts/A.tsx"]) {
      expect(run(fixture(p, body).root).status).toBe(0);
    }
  });
  it("exempts legacy code (src/pages and the old components) until Task 14", () => {
    const body = `export const A = () => <div className="p-[13px]" style={{ top: 1 }} data-c="#abcdef" />;\n`;
    for (const p of ["src/pages/A.tsx", "src/components/ActionDialog.tsx"]) {
      expect(run(fixture(p, body).root).status).toBe(0);
    }
    expect(run(fixture("src/components/NewThing.tsx", body).root).status).toBe(1);
  });
});
