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

// Comments and string literals (' " `, template literals may span lines), in source order.
const TOKEN = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/g;
const ARBITRARY = /(?<![\w-])[a-z][a-z0-9-]*-\[[^\]]+\]/;
const HEX = /#[0-9a-fA-F]{3,8}\b/;
const INLINE_STYLE = /style\s*=\s*\{\{/;

function lineOf(text, offset) {
  let n = 1;
  for (let i = 0; i < offset; i++) if (text.charCodeAt(i) === 10) n++;
  return n;
}

// Returns [{line, msg}] for one file. Comments are ignored; arbitrary values and hex
// colours only count inside string literals (CSS files: anywhere outside comments).
function scan(text, isCss) {
  const found = [];
  let code = "";
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    const tok = m[0];
    const isComment = tok.startsWith("//") || tok.startsWith("/*");
    code += text.slice(last, m.index)+ (isComment || !isCss ? tok.replace(/[^\n]/g, " ") : tok);
    last = m.index + tok.length;
    if (isComment || isCss) continue;
    if (ARBITRARY.test(tok)) found.push({ line: lineOf(text, m.index + tok.search(ARBITRARY)), msg: "arbitrary value in class string" });
    const hex = tok.search(HEX);
    if (hex >= 0) found.push({ line: lineOf(text, m.index + hex), msg: "hex colour" });
  }
  code += text.slice(last);
  const outside = isCss ? [[HEX, "hex colour"]] : [[INLINE_STYLE, "inline style"]];
  for (const [re, msg] of outside) {
    for (const m of code.matchAll(new RegExp(re, "g"))) found.push({ line: lineOf(code, m.index), msg });
  }
  return found;
}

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
  if (allowed.some((a) => a.test(rel))) continue;
  const text = readFileSync(file, "utf8");
  for (const { line, msg } of scan(text, file.endsWith(".css"))) {
    console.log(`${rel}:${line}: ${msg}`);
    failures++;
  }
}
// Forced colours: `outline-none` removes the outline that forced-colours mode would show in
// place of our box-shadow focus rings. Tailwind v4's `outline-hidden` keeps it there. Every
// file under src/ counts, the vendored primitives too.
const OUTLINE_NONE = /(?<![\w-])outline-none(?![\w-])/;
for (const file of walk(join(root, "src"))) {
  if (!/\.(tsx?|jsx?)$/.test(file)) continue;
  const rel = relative(root, file).split(sep).join("/");
  const text = readFileSync(file, "utf8");
  for (const m of text.matchAll(TOKEN)) {
    const tok = m[0];
    if (tok.startsWith("//") || tok.startsWith("/*")) continue;
    const at = tok.search(OUTLINE_NONE);
    if (at >= 0) {
      console.log(`${rel}:${lineOf(text, m.index + at)}: outline-none (use outline-hidden, so forced colours keeps a focus outline)`);
      failures++;
    }
  }
}

if (failures) {
  console.log(`\n${failures} token violation(s)`);
  process.exit(1);
}
