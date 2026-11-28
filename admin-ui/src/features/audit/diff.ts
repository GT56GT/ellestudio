// A before and after value as the lines that changed. The audit log keeps both for the actions
// that edit something (limits, group settings, bonus), and an admin wants to see what moved, not
// two whole objects side by side.

export interface DiffLine {
  kind: "removed" | "added";
  text: string;
}

// hasDiff is true when an entry's detail holds both sides.
export function hasDiff(detail: Record<string, unknown> | null): detail is Record<string, unknown> & { before: unknown; after: unknown } {
  return !!detail && "before" in detail && "after" in detail;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

// flatten turns nested values into path -> value, so two shapes can be compared field by field.
function flatten(v: unknown, path: string, out: Map<string, string>) {
  if (isObject(v) && Object.keys(v).length > 0) {
    for (const [k, child] of Object.entries(v)) flatten(child, path ? `${path}.${k}` : k, out);
  } else if (Array.isArray(v) && v.length > 0) {
    v.forEach((child, i) => flatten(child, `${path}[${i}]`, out));
  } else {
    out.set(path, JSON.stringify(v) ?? String(v));
  }
}

const line = (kind: DiffLine["kind"], path: string, value: string): DiffLine => ({ kind, text: path ? `${path}: ${value}` : value });

// diffLines lists what changed between two values: a removed line for the old value and an added
// line for the new one, by field path. Fields that did not change are left out.
export function diffLines(before: unknown, after: unknown): DiffLine[] {
  const a = new Map<string, string>();
  const b = new Map<string, string>();
  flatten(before, "", a);
  flatten(after, "", b);
  const out: DiffLine[] = [];
  for (const path of new Set([...a.keys(), ...b.keys()])) {
    const was = a.get(path);
    const now = b.get(path);
    if (was === now) continue;
    if (was !== undefined) out.push(line("removed", path, was));
    if (now !== undefined) out.push(line("added", path, now));
  }
  return out;
}
