// Design-token guard: feature code must use theme tokens, not arbitrary values.
// Flags `-[` inside className, inline `style={{`, and hex colours.
// Usage: node scripts/check-tokens.mjs [root]   (root defaults to the admin-ui dir)
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(process.argv[2] ?? join(fileURLToPath(import.meta.url), "..", ".."));

// Only these folders are checked.
const checked = ["src/features/", "src/app/", "src/components/"];
// Allowed to use raw values: the primitives, the stylesheet, chart internals.
const allowed = [/^src\/components\/ui\//, /^src\/styles\//, /^src\/features\/[^/]+\/charts\//];
// Legacy: src/pages/ and the old src/components/*.tsx are removed in Task 14 of the redesign,
// so they are exempt until then. (src/pages/ is outside `checked`; the old components are listed here.)
const legacyComponents = new Set([
  "src/components/ActionDialog.tsx",
  "src/components/Icons.tsx",
  "src/components/Meter.tsx",
  "src/components/States.tsx",
  "src/components/Tally.tsx",
  "src/components/Wave.tsx",
  "src/components/useLoad.ts",
]);

const rules = [
  { re: /className\s*=\s*(?:"[^"]*-\[[^"]*"|\{[^}]*-\[[^}]*\})/, msg: "arbitrary value in className" },
  { re: /style\s*=\s*\{\{/, msg: "inline style" },
  { re: /#[0-9a-fA-F]{3,8}\b/, msg: "hex colour" },
];

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p);
    else if (/\.(tsx?|jsx?|css)$/.test(name)) yield p;
  }
}

let failures = 0;
for (const file of walk(join(root, "src"))) {
  const rel = relative(root, file).split(sep).join("/");
  if (!checked.some((c) => rel.startsWith(c))) continue;
  if (allowed.some((a) => a.test(rel)) || legacyComponents.has(rel)) continue;
  readFileSync(file, "utf8").split("\n").forEach((line, i) => {
    for (const { re, msg } of rules) {
      if (re.test(line)) {
        console.log(`${rel}:${i + 1}: ${msg}`);
        failures++;
      }
    }
  });
}
if (failures) {
  console.log(`\n${failures} token violation(s)`);
  process.exit(1);
}
