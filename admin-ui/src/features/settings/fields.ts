import type { OverrideKey, Overrides, StatusLimits } from "@/lib/types";

// How a limit is shown. Time limits are stored in seconds; transcription is shown in minutes.
export type Unit = "characters" | "min" | "seconds" | "count";

export interface Field {
  key: OverrideKey;
  label: string;
  /** The key of this limit in the bot's defaults and in-force limits. */
  from: keyof StatusLimits;
  unit: Unit;
}

export interface Group {
  id: "person" | "everyone" | "groups" | "invites";
  /** The tab's name. */
  tab: string;
  title: string;
  note: string;
  fields: Field[];
}

export const groups: Group[] = [
  {
    id: "person",
    tab: "Each person",
    title: "Each person, per day",
    note: "Admins are never limited.",
    fields: [
      { key: "daily_chars", label: "Characters read aloud", from: "user_chars", unit: "characters" },
      { key: "daily_audio_secs", label: "Transcription", from: "user_audio_secs", unit: "min" },
      { key: "daily_creations", label: "New voices", from: "user_creations", unit: "count" },
      { key: "daily_dicts", label: "New dictionaries", from: "user_dicts", unit: "count" },
      { key: "max_tts_chars", label: "Longest text in one message", from: "max_tts_chars", unit: "characters" },
    ],
  },
  {
    id: "everyone",
    tab: "Everyone",
    title: "Everyone together, per day",
    note: "Protects your Cartesia credits. 0 means no cap.",
    fields: [
      { key: "studio_daily_chars", label: "Characters", from: "studio_chars", unit: "characters" },
      { key: "studio_daily_audio_secs", label: "Transcription", from: "studio_audio_secs", unit: "min" },
    ],
  },
  {
    id: "groups",
    tab: "Groups",
    title: "Groups",
    note: "Group admins can lower their own group's limits, never raise them.",
    fields: [
      { key: "group_chars", label: "Characters per group, per day", from: "group_chars", unit: "characters" },
      { key: "group_secs", label: "Transcription per group, per day", from: "group_secs", unit: "min" },
      { key: "groups_total_chars", label: "Characters, all groups together", from: "groups_total_chars", unit: "characters" },
      { key: "groups_total_secs", label: "Transcription, all groups together", from: "groups_total_secs", unit: "min" },
      { key: "group_cooldown_secs", label: "Wait between one person's requests", from: "group_cooldown_secs", unit: "seconds" },
    ],
  },
  {
    id: "invites",
    tab: "Invites",
    title: "Invites",
    note: "Bonus characters for a new user and the friend who invited them. 0 turns invites off.",
    fields: [
      { key: "referral_bonus", label: "Bonus characters each", from: "referral_bonus", unit: "characters" },
      { key: "referral_daily_cap", label: "Rewards an inviter can earn a day", from: "referral_daily_cap", unit: "count" },
    ],
  },
];

export const allFields = groups.flatMap((g) => g.fields);

export const toShown = (f: Field, stored: number) => (f.unit === "min" ? Math.round(stored / 60) : stored);
export const toStored = (f: Field, shown: number) => (f.unit === "min" ? shown * 60 : shown);

/** The unit beside a label; counts have none. */
export const unitLabel = (f: Field) => (f.unit === "count" ? "" : f.unit === "min" ? "min" : f.unit === "seconds" ? "s" : "chars");

/** What the inputs hold: one string per limit, "" meaning "use the default". */
export type Draft = Record<OverrideKey, string>;

export function draftFrom(o: Overrides): Draft {
  const d = {} as Draft;
  for (const f of allFields) {
    const v = o[f.key];
    d[f.key] = v === undefined ? "" : String(toShown(f, v));
  }
  return d;
}

export const sameDraft = (a: Draft, b: Draft) => allFields.every((f) => a[f.key] === b[f.key]);

/**
 * The limits to save for a draft. An empty field is left out, which sends it back to the
 * default (never 0, which would mean "no cap"). A field the admin did not touch keeps the exact
 * stored value, so a time that is not a whole number of minutes is not rounded by saving.
 */
export function overridesFor(draft: Draft, base: Draft, stored: Overrides): Overrides {
  const out: Overrides = {};
  for (const f of allFields) {
    const raw = draft[f.key];
    if (raw === "") continue;
    const kept = stored[f.key];
    out[f.key] = raw === base[f.key] && kept !== undefined ? kept : toStored(f, Number(raw));
  }
  return out;
}
