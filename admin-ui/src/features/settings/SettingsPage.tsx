import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { navItem } from "@/app/nav";
import { ConfirmAction } from "@/components/ConfirmAction";
import { Page } from "@/components/Page";
import { Failed } from "@/components/States";
import { useToast } from "@/components/Toast";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { isTelegram, useMainButton } from "@/lib/telegram";
import type { OverrideKey, Overrides } from "@/lib/types";
import { allFields, draftFrom, overridesFor, sameDraft, toShown, type Draft } from "./fields";
import { LimitsForm, withUnit } from "./LimitsForm";
import { PauseCard } from "./PauseCard";
import { SETTINGS_KEY, useSettings, type SettingsData } from "./useSettings";

// The draft and what it is measured against. `base` is the last saved state shown as inputs, and
// `stored` the exact values behind it. `version` says which loaded data they came from.
interface Seed {
  draft: Draft;
  base: Draft;
  stored: Overrides;
  version: string;
}

const versionOf = (o: Overrides) => JSON.stringify(allFields.map((f) => o[f.key] ?? null));
const seedFrom = (o: Overrides): Seed => ({ draft: draftFrom(o), base: draftFrom(o), stored: o, version: versionOf(o) });

// The same shapes as the page, so nothing jumps when the data arrives.
function Loading() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading" className="col-span-12 space-y-3">
      <Skeleton className="h-24 w-full rounded-lg" />
      <Skeleton className="h-72 w-full rounded-lg" />
    </div>
  );
}

type Dialog = "save" | "pause" | "resume";

export function SettingsPage() {
  const nav = navItem("/settings");
  const notify = useToast();
  const client = useQueryClient();
  const query = useSettings();
  const data = query.data;
  const inTelegram = isTelegram();
  const [seed, setSeed] = useState<Seed | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  // A ref, not state: two MainButton taps in the same tick both see the old state.
  const opening = useRef(false);

  // The draft is seeded once for each version of the saved limits. A new version is merged in
  // field by field against the old base, so a refetch never wipes what an admin is typing and
  // never turns another admin's change to an untouched field into a change of theirs: a field
  // the admin edited keeps their value (even if the server changed it too, and it still counts
  // as a change); every other field takes the fresh saved value.
  let current = seed;
  if (data && versionOf(data.overrides) !== seed?.version) {
    const fresh = seedFrom(data.overrides);
    if (!seed) current = fresh;
    else {
      const draft = { ...fresh.base };
      for (const f of allFields) if (seed.draft[f.key] !== seed.base[f.key]) draft[f.key] = seed.draft[f.key];
      current = { draft, base: fresh.base, stored: fresh.stored, version: fresh.version };
    }
    setSeed(current);
  }

  const dirty = !!current && !sameDraft(current.draft, current.base);
  const open = (kind: Dialog) => {
    if (opening.current) return;
    opening.current = true;
    setDialog(kind);
  };
  const close = () => {
    opening.current = false;
    setDialog(null);
  };

  // Inside Telegram the MainButton is Save. It shows only with something to save, and steps aside
  // while the confirm sheet is open so it never sits on top of the sheet's own buttons.
  useMainButton(inTelegram && dirty && !dialog ? { text: "Save limits", onClick: () => open("save") } : null);

  const refresh = () => void client.invalidateQueries({ queryKey: SETTINGS_KEY });
  const edit = (key: OverrideKey, value: string) => setSeed((s) => (s ? { ...s, draft: { ...s.draft, [key]: value } } : s));
  const discard = () => setSeed((s) => (s ? { ...s, draft: s.base } : s));

  const failed = query.isError && (
    <div className="col-span-12">
      <Failed message={query.error.message} retry={() => void query.refetch()} />
    </div>
  );

  if (!data || !current) {
    return (
      <Page title={nav.label} lede={nav.lede}>
        {query.isError ? failed : <Loading />}
      </Page>
    );
  }

  const { draft, base, stored } = current;
  const changes = allFields
    .filter((f) => draft[f.key] !== base[f.key])
    .map((f) => {
      if (draft[f.key] === "") {
        const def = data.defaults ? withUnit(f, toShown(f, data.defaults[f.from])) : null;
        return `${f.label}: back to the default${def !== null ? ` (${def})` : ""}`;
      }
      return `${f.label}: ${withUnit(f, Number(draft[f.key]))}`;
    });
  const paused = !!data.overrides.paused;

  return (
    <Page title={nav.label} lede={nav.lede}>
      {failed}
      <PauseCard paused={paused} onPause={() => open("pause")} onResume={() => open("resume")} />

      {!data.defaults ? (
        <div className="col-span-12">
          <Alert tone="info">Ellie hasn't reported its defaults yet, so empty fields show no default. They fill in once the latest bot is running.</Alert>
        </div>
      ) : (
        !data.bot_online && (
          <div className="col-span-12">
            <Alert tone="warning">Ellie isn't connected right now. Changes are saved and Ellie uses them when it is back.</Alert>
          </div>
        )
      )}

      <LimitsForm draft={draft} base={base} defaults={data.defaults} limits={data.limits} onChange={edit} />

      <div className="col-span-12 flex flex-wrap items-center justify-end gap-3">
        <p className="min-w-0 flex-1 text-sm text-muted sm:text-right">
          {changes.length ? `${changes.length} unsaved ${changes.length === 1 ? "change" : "changes"}` : "Empty fields use the server's defaults."}
        </p>
        {dirty && (
          <button
            type="button"
            onClick={discard}
            className="inline-flex h-11 items-center justify-center rounded-sm border border-input px-4 text-base font-label text-fg outline-hidden hover:bg-page focus-visible:ring-2 focus-visible:ring-brand"
          >
            Discard changes
          </button>
        )}
        {!inTelegram && (
          <button
            type="button"
            disabled={!dirty}
            onClick={() => open("save")}
            className="inline-flex h-11 items-center justify-center rounded-sm bg-action px-4 text-base font-label text-on-action outline-hidden focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-50"
          >
            Save limits
          </button>
        )}
      </div>

      {dialog === "save" && (
        <ConfirmAction<{ overrides?: Overrides }>
          title="Save limits"
          summary={
            <>
              Ellie switches to these within 30 seconds, without a redeploy:
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {changes.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </>
          }
          confirmLabel="Save limits"
          path="/api/settings"
          body={{ overrides: overridesFor(draft, base, stored) }}
          onClose={close}
          onDone={(out) => {
            // What the server kept is the new "saved" state, so nothing is left to save.
            // Written to the cache first: until the refetch returns, the cached data would
            // otherwise look like a newer version and put the old values back.
            if (out?.overrides) {
              client.setQueryData<SettingsData>(SETTINGS_KEY, { ...data, overrides: out.overrides });
              setSeed(seedFrom(out.overrides));
            }
            close();
            refresh();
            notify("Saved. Ellie uses the new limits within 30 seconds.", "success");
          }}
        />
      )}
      {dialog === "pause" && (
        <ConfirmAction
          title="Pause voice work"
          summary="Within 30 seconds, nobody can start a reading, transcription or new voice until you resume. Jobs already running finish."
          confirmLabel="Pause voice work"
          danger
          path="/api/pause"
          body={{ paused: true }}
          onClose={close}
          onDone={() => {
            close();
            refresh();
            notify("Voice work pauses within 30 seconds.", "success");
          }}
        />
      )}
      {dialog === "resume" && (
        <ConfirmAction
          title="Resume voice work"
          summary="Ellie starts taking readings again within 30 seconds."
          confirmLabel="Resume voice work"
          path="/api/pause"
          body={{ paused: false }}
          onClose={close}
          onDone={() => {
            close();
            refresh();
            notify("Voice work resumes within 30 seconds.", "success");
          }}
        />
      )}
    </Page>
  );
}
