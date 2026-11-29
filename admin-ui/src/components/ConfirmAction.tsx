import { useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useShell } from "@/app/useShell";
import { RegisterBack } from "@/components/Page";
import { Alert } from "@/components/ui/alert";
import { DragToConfirm } from "@/components/ui/drag-to-confirm";
import { SettleModal } from "@/components/ui/settle-modal";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ApiError, post } from "@/lib/api";
import { cn } from "@/lib/cn";
import { haptic } from "@/lib/telegram";

// A confirm dialog with an optional form: `fields` renders inside it.
export interface ConfirmActionProps<T> {
  title: string;
  // What will happen, in plain words; shown above the form.
  summary: ReactNode;
  // Says what happens: "Ban Ada", not "OK".
  confirmLabel: string;
  // A hard-to-undo action: the confirm control is a drag handle (or hold Enter), not a button.
  danger?: boolean;
  path: string;
  // Extra values for the request, merged in with `fields` (the reason always wins).
  body?: Record<string, unknown>;
  fields?: Record<string, unknown>;
  // Inputs shown between the summary and the reason.
  children?: ReactNode;
  // Disables confirm (for example while a field is invalid); the text says why.
  blocked?: string | null;
  onDone: (result: T) => void;
  onClose: () => void;
}

const MIN_REASON = 3;

const button =
  "inline-flex h-11 items-center justify-center rounded-sm px-4 text-base font-label outline-hidden focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-50";

// ConfirmAction confirms one admin change. Every change needs a reason (3 to 300 characters),
// which goes in the audit log. A dialog on desktop and tablet, a bottom sheet on the phone shell
// (and so inside Telegram). Escape or Cancel closes it. The error from the server stays in the
// dialog, so the admin can fix it and try again.
export function ConfirmAction<T>(p: ConfirmActionProps<T>) {
  const phone = useShell() === "mobile";
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reasonId = useId();
  const whyId = useId();
  // A ref, not state: two taps in the same tick (a MainButton, a fast double click) both read the
  // state from before the first one set it.
  const sending = useRef(false);

  // On the phone shell the sheet takes over Telegram's BackButton: it closes the sheet.
  const registerBack = useContext(RegisterBack);
  const closeRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (!phone) return;
    return registerBack(() => closeRef.current());
  }, [phone, registerBack]);

  const trimmed = reason.trim();
  const missing = trimmed.length < MIN_REASON ? "Add a reason first" : null;
  const stopped = busy || !!missing || !!p.blocked;
  // Why confirm is off, in words: a tooltip alone never shows on touch.
  const why = busy ? null : (p.blocked ?? missing);

  const close = () => {
    if (!busy) p.onClose();
  };
  closeRef.current = close;
  const submit = async () => {
    if (stopped || sending.current) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    try {
      const out = await post<T>(p.path, { ...p.body, ...p.fields, reason: trimmed });
      haptic("success");
      p.onDone(out);
    } catch (e) {
      haptic("error");
      setError(e instanceof ApiError ? e.message : "That didn't work. Try again.");
      sending.current = false;
      setBusy(false);
    }
  };

  const form = (
    <div className="space-y-4">
      {p.children}
      <div className="space-y-1">
        <label htmlFor={reasonId} className="text-sm font-label">
          Reason
        </label>
        <textarea
          id={reasonId}
          rows={3}
          maxLength={300}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Why? This goes in the audit log."
          className="block w-full resize-none rounded-sm border border-input bg-surface px-3 py-2 text-base text-fg placeholder:text-muted outline-hidden focus-visible:ring-2 focus-visible:ring-brand"
        />
      </div>
      {error && <Alert tone="danger">{error}</Alert>}
      {why && (
        <p id={whyId} className={cn("text-sm text-muted", !p.danger && "text-right")}>
          {why}
        </p>
      )}
      <div className={p.danger ? "space-y-3" : "flex justify-end gap-2"}>
        {p.danger && (
          <DragToConfirm
            tone="danger"
            icon="trash"
            label={p.confirmLabel}
            confirmedLabel="Working…"
            confirmed={busy}
            disabled={stopped}
            onGesture={() => haptic("light")}
            onConfirm={() => void submit()}
          />
        )}
        <button
          type="button"
          onClick={close}
          disabled={busy}
          className={`${button} ${p.danger ? "w-full text-muted hover:text-fg" : "border border-input text-fg hover:bg-page"}`}
        >
          Cancel
        </button>
        {!p.danger && (
          <button
            type="button"
            onClick={() => void submit()}
            disabled={stopped}
            title={p.blocked ?? missing ?? undefined}
            aria-describedby={why ? whyId : undefined}
            className={`${button} bg-action text-on-action`}
          >
            {busy ? "Working…" : p.confirmLabel}
          </button>
        )}
      </div>
    </div>
  );

  if (phone) {
    return (
      <Sheet open onOpenChange={(open) => !open && close()}>
        <SheetContent side="bottom">
          <SheetHeader>
            <SheetTitle>{p.title}</SheetTitle>
            <SheetDescription>{p.summary}</SheetDescription>
          </SheetHeader>
          <SheetBody className="pb-inset">{form}</SheetBody>
        </SheetContent>
      </Sheet>
    );
  }
  return (
    <SettleModal open onClose={close} title={p.title} description={p.summary}>
      {form}
    </SettleModal>
  );
}
