import { useId, useState } from "react";
import { ConfirmAction } from "@/components/ConfirmAction";
import { StretchSwitch } from "@/components/ui/stretch-switch";
import { cn } from "@/lib/cn";
import { n } from "@/lib/format";
import type { GroupRow, GroupSettings } from "@/lib/types";

// The server's caps (internal/admin: maxGroupChars and maxReadChars). 0 means the studio's own limit.
export const MAX_DAILY = 1_000_000;
export const MAX_READ = 10_000;

const switches: { key: "paused" | "admins_only" | "no_speak" | "no_transcribe"; label: string }[] = [
  { key: "paused", label: "Pause Ellie here" },
  { key: "admins_only", label: "Only group admins can use Ellie" },
  { key: "no_speak", label: "Turn off reading aloud" },
  { key: "no_transcribe", label: "Turn off transcription" },
];

const input = "block h-11 w-full rounded-sm border border-input bg-surface px-3 text-base text-fg outline-hidden placeholder:text-muted focus-visible:ring-2 focus-visible:ring-brand";

function NumberField({ label, hint, max, value, onChange }: { label: string; hint: string; max: number; value: number; onChange: (v: number) => void }) {
  const id = useId();
  const over = value > max;
  return (
    <div className="min-w-0 space-y-1">
      <label htmlFor={id} className="text-sm font-label">
        {label}
      </label>
      <input
        id={id}
        className={cn(input, over && "border-danger")}
        inputMode="numeric"
        value={value ? String(value) : ""}
        placeholder="Studio limit"
        aria-invalid={over}
        aria-describedby={`${id}-hint`}
        onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, "")) || 0)}
      />
      <p id={`${id}-hint`} className={cn("text-sm", over ? "text-danger" : "text-muted")}>
        {over ? `Up to ${n(max)}.` : hint}
      </p>
    </div>
  );
}

// One group's settings, the same ones the group's own admins can change. Saving needs a reason, so
// the button opens the confirm dialog; the form itself stays where it is.
export function GroupSettingsForm({ group, name, onSaved }: { group: GroupRow; name: string; onSaved: (message: string) => void }) {
  const [draft, setDraft] = useState<GroupSettings>(() => ({ ...(group.settings as GroupSettings) }));
  const [saving, setSaving] = useState(false);
  const daily = draft.daily_chars ?? 0;
  const max = draft.max_chars ?? 0;
  const blocked = daily > MAX_DAILY ? `Characters a day: up to ${n(MAX_DAILY)}` : max > MAX_READ ? `Longest text: up to ${n(MAX_READ)}` : null;

  return (
    <div className="space-y-4">
      <p className="text-base text-muted">These are the same settings the group's own admins can change.</p>
      <div className="grid gap-x-6 lg:grid-cols-2">
        {switches.map((sw) => (
          <StretchSwitch key={sw.key} label={sw.label} checked={!!draft[sw.key]} onChange={(v) => setDraft({ ...draft, [sw.key]: v })} />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2 lg:gap-6">
        <NumberField
          label="Characters a day for the group"
          hint="Empty means the studio's limit. Yours can only be lower."
          max={MAX_DAILY}
          value={daily}
          onChange={(v) => setDraft({ ...draft, daily_chars: v })}
        />
        <NumberField
          label="Longest text one message can read"
          hint="Empty means the studio's limit. Yours can only be lower."
          max={MAX_READ}
          value={max}
          onChange={(v) => setDraft({ ...draft, max_chars: v })}
        />
      </div>
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setSaving(true)}
          className="inline-flex h-11 items-center justify-center rounded-sm bg-action px-4 text-base font-label text-on-action outline-hidden focus-visible:ring-2 focus-visible:ring-brand"
        >
          Save settings
        </button>
      </div>
      {saving && (
        <ConfirmAction
          title={`Settings for ${name}`}
          summary="These are the same settings the group's own admins can change. Limits can only lower the studio's, never raise them."
          confirmLabel="Save settings"
          path={`/api/groups/${group.id}/settings`}
          body={{ settings: draft }}
          blocked={blocked}
          onClose={() => setSaving(false)}
          onDone={() => {
            setSaving(false);
            onSaved(`Saved settings for ${name}.`);
          }}
        />
      )}
    </div>
  );
}
