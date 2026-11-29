import { useId } from "react";
import { AnimatedTabs } from "@/components/ui/animated-tabs";
import { FormDescription, FormItem, FormLabel, Input } from "@/components/ui/form";
import { n } from "@/lib/format";
import type { OverrideKey, StatusLimits } from "@/lib/types";
import { groups, toShown, unitLabel, type Draft, type Field } from "./fields";

/** A limit with its unit, the way the page says it: "20 min", "5 s", "5,000". */
export const withUnit = (f: Field, shown: number) => (f.unit === "min" ? `${n(shown)} min` : f.unit === "seconds" ? `${n(shown)} s` : n(shown));

function LimitField({
  field,
  value,
  defaults,
  limits,
  onChange,
}: {
  field: Field;
  value: string;
  defaults: StatusLimits | null;
  limits: StatusLimits | null;
  onChange: (key: OverrideKey, value: string) => void;
}) {
  const id = useId();
  const def = defaults ? toShown(field, defaults[field.from]) : null;
  const inUse = limits ? toShown(field, limits[field.from]) : null;
  const unit = unitLabel(field);
  return (
    <FormItem>
      <FormLabel htmlFor={id}>
        {field.label} {unit && <span className="font-normal text-muted">({unit})</span>}
      </FormLabel>
      <Input
        id={id}
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        value={value}
        placeholder={def !== null ? `${n(def)} (default)` : "Default"}
        aria-describedby={inUse !== null ? `${id}-now` : undefined}
        onChange={(e) => onChange(field.key, e.target.value.replace(/\D/g, ""))}
      />
      {/* Under the input, so the input does not change width when the button appears. */}
      {(inUse !== null || value !== "") && (
        <div className="flex items-center justify-between gap-2">
          {inUse !== null ? (
            <FormDescription id={`${id}-now`} className="tabular-nums">
              In use now: {withUnit(field, inUse)}
            </FormDescription>
          ) : (
            <span />
          )}
          {value !== "" && (
            <button
              type="button"
              aria-label={`Use default for ${field.label}`}
              onClick={() => onChange(field.key, "")}
              className="inline-flex min-h-11 shrink-0 items-center rounded-sm px-2 text-sm font-label text-accent underline outline-hidden focus-visible:ring-2 focus-visible:ring-brand"
            >
              Use default
            </button>
          )}
        </div>
      )}
    </FormItem>
  );
}

export interface LimitsFormProps {
  draft: Draft;
  /** What was last saved, to count what changed in each tab. */
  base: Draft;
  defaults: StatusLimits | null;
  limits: StatusLimits | null;
  onChange: (key: OverrideKey, value: string) => void;
}

// The limits in four tabs. Every field stays in the draft whichever tab is showing, so an edit
// in one tab is not lost by looking at another; the tab shows how many of its own are unsaved.
export function LimitsForm({ draft, base, defaults, limits, onChange }: LimitsFormProps) {
  const tabs = groups.map((g) => ({
    id: g.id,
    label: g.tab,
    badge: g.fields.filter((f) => draft[f.key] !== base[f.key]).length,
    badgeLabel: "unsaved",
    content: (
      <section aria-label={g.title} className="space-y-4">
        <div>
          <h2 className="text-lg font-title text-fg">{g.title}</h2>
          <p className="text-sm text-muted">{g.note}</p>
        </div>
        <div className="grid gap-4 lg:grid-cols-2 lg:gap-x-6">
          {g.fields.map((f) => (
            <LimitField key={f.key} field={f} value={draft[f.key]} defaults={defaults} limits={limits} onChange={onChange} />
          ))}
        </div>
      </section>
    ),
  }));
  return (
    <div className="col-span-12 min-w-0 rounded-lg border border-line bg-surface p-4">
      <AnimatedTabs label="Limits" tabs={tabs} />
    </div>
  );
}
