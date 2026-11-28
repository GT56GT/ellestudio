import { useId, useState } from "react";
import { ConfirmAction } from "@/components/ConfirmAction";
import { Alert } from "@/components/ui/alert";
import { MorphingButton, type ButtonStatus } from "@/components/ui/morphing-button";
import { StepPanels, Stepper } from "@/components/ui/stepper";
import { ApiError, post } from "@/lib/api";
import { cn } from "@/lib/cn";
import { n } from "@/lib/format";
import { haptic, isTelegram, useMainButton } from "@/lib/telegram";
import type { Audience } from "./useAnnouncements";

// The server's limit: one announcement has to fit in one Telegram message.
export const MAX = 3500;

const STEPS = [{ title: "Write" }, { title: "Test" }, { title: "Send" }];

const audiences: { value: Audience; label: string }[] = [
  { value: "everyone", label: "Everyone who uses Ellie's private chat" },
  { value: "active_30d", label: "Only people active in the last 30 days" },
];

const people = (count: number) => `${n(count)} ${count === 1 ? "person" : "people"}`;

const button =
  "inline-flex h-11 items-center justify-center rounded-sm px-4 text-base font-label outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-50";
const primary = `${button} bg-action text-on-action`;
const secondary = `${button} border border-input text-fg hover:bg-page`;

export interface ComposerProps {
  /** How many people each audience reaches. */
  sizes: Record<Audience, number>;
  /** Another announcement is queued or going out, so a new one has to wait. */
  blocked: boolean;
  /** The server took the announcement and will send it to this many people. */
  onSent: (recipients: number) => void;
  /** The send dialog was closed without sending. */
  onDismissed: () => void;
}

// The preview is how the message will look in Telegram: the 📣 the bot adds, and the opt-out
// button every announcement carries.
function Preview({ text }: { text: string }) {
  return (
    <section aria-labelledby="preview-title" className="col-span-12 min-w-0 space-y-3 lg:col-span-4">
      <h2 id="preview-title" className="text-lg font-title text-fg">
        Preview
      </h2>
      {text.trim() ? (
        <div className="max-h-80 min-w-0 space-y-3 overflow-y-auto rounded-lg border border-line bg-surface p-4">
          <p className="whitespace-pre-wrap wrap-anywhere text-base text-fg">📣 {text}</p>
          <p className="rounded-sm border border-line bg-page px-3 py-2 text-center text-sm text-muted">🔕 Stop these messages</p>
        </div>
      ) : (
        <p className="rounded-lg border border-line bg-surface p-4 text-sm text-muted">Your message shows here as you write it.</p>
      )}
    </section>
  );
}

// Composer is the announcement's three steps: Write, Test, Send. Send only opens for the exact
// text a test was sent for, so what was checked is what goes out.
export function Composer({ sizes, blocked, onSent, onDismissed }: ComposerProps) {
  const [step, setStep] = useState(0);
  const [text, setText] = useState("");
  const [audience, setAudience] = useState<Audience>("everyone");
  // The text a test was last sent for. Any edit makes it stale, so it never matches again.
  const [tested, setTested] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const textId = useId();
  const countId = useId();
  const overId = useId();
  const inTelegram = isTelegram();

  // Counted like the server counts (code points), so an emoji is one, not two.
  const length = [...text].length;
  const over = length - MAX;
  const canWrite = text.trim() !== "" && over <= 0;
  const reach = sizes[audience];
  const testedNow = tested === text;
  const sendBlock = blocked ? "Another announcement is still going out. Wait for it, or cancel it first." : reach === 0 ? "Nobody is in this audience yet." : null;
  const canSend = canWrite && testedNow && !sendBlock;
  const sendLabel = `Send to ${people(reach)}`;

  const edit = (value: string) => {
    setText(value);
    setTestError(null);
  };

  const sendTest = async () => {
    if (testing || !canWrite) return;
    const sentText = text;
    setTesting(true);
    setTestError(null);
    try {
      await post("/api/broadcasts/test", { text: sentText });
      setTested(sentText);
      haptic("success");
    } catch (e) {
      setTested(null);
      setTestError(e instanceof ApiError ? e.message : "Couldn't send the test.");
      haptic("error");
    } finally {
      setTesting(false);
    }
  };

  // Telegram's MainButton is the step's one main action inside Telegram. It steps aside while
  // the confirm sheet is open, so it never sits on top of the sheet's own buttons.
  const main = !inTelegram || confirming
    ? null
    : step === 0
      ? { text: "Continue to test", onClick: () => setStep(1), enabled: canWrite }
      : step === 1
        ? testedNow
          ? { text: "Continue to send", onClick: () => setStep(2) }
          : { text: testing ? "Sending test…" : "Send a test to me", onClick: () => void sendTest(), enabled: !testing && canWrite }
        : canSend
          ? { text: sendLabel, onClick: () => setConfirming(true) }
          : null;
  useMainButton(main);

  const testStatus: ButtonStatus = testing ? "loading" : testError ? "error" : testedNow ? "success" : "idle";

  const writeStep = (
    <div className="space-y-4">
      <div className="space-y-1">
        <label htmlFor={textId} className="text-sm font-label">
          Message
        </label>
        <textarea
          id={textId}
          rows={6}
          value={text}
          onChange={(e) => edit(e.target.value)}
          placeholder="What's new? Plain text; links work."
          aria-describedby={`${countId} ${over > 0 ? overId : ""}`}
          aria-invalid={over > 0}
          className="block w-full resize-y rounded-sm border border-input bg-surface px-3 py-2 text-base text-fg placeholder:text-muted outline-none focus-visible:ring-2 focus-visible:ring-brand"
        />
        <p id={countId} className={cn("text-sm tabular-nums", over > 0 ? "text-danger" : "text-muted")}>
          {n(length)} of {n(MAX)} characters
        </p>
        {over > 0 && (
          <p id={overId} className="text-sm font-label text-danger">
            {n(over)} {over === 1 ? "character" : "characters"} over the limit. Shorten it to go on.
          </p>
        )}
      </div>
      <fieldset className="space-y-1">
        <legend className="text-sm font-label">Who gets it</legend>
        {audiences.map((a) => (
          <label key={a.value} className="flex min-h-11 cursor-pointer items-center gap-3 text-base text-fg">
            <input
              type="radio"
              name="audience"
              checked={audience === a.value}
              onChange={() => setAudience(a.value)}
              className="size-5 shrink-0 accent-brand outline-none focus-visible:ring-2 focus-visible:ring-brand"
            />
            <span className="min-w-0 wrap-anywhere">
              {a.label} <span className="tabular-nums text-muted">({n(sizes[a.value])})</span>
            </span>
          </label>
        ))}
      </fieldset>
      {!inTelegram && (
        <div className="flex justify-end">
          <button type="button" disabled={!canWrite} onClick={() => setStep(1)} className={primary}>
            Continue to test
          </button>
        </div>
      )}
    </div>
  );

  const testStep = (
    <div className="space-y-4">
      <p className="text-base text-fg">Send this message to yourself in Telegram first, to see how it looks. Only you get the test.</p>
      {testError && <Alert tone="danger">{testError}</Alert>}
      {testedNow && !testing && <Alert tone="success">Sent to you in Telegram. Check how it looks before sending it to everyone.</Alert>}
      {!testedNow && <p className="text-sm text-muted">You can go on once a test of this exact text has been sent. Changing the text means testing again.</p>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={() => setStep(0)} className={secondary}>
          Back
        </button>
        <div className="flex flex-wrap items-center justify-end gap-3">
          {inTelegram ? (
            testedNow && (
              <button type="button" disabled={testing} onClick={() => void sendTest()} className={secondary}>
                Send test again
              </button>
            )
          ) : (
            <MorphingButton
              variant="secondary"
              status={testStatus}
              idleText="Send a test to me"
              loadingText="Sending…"
              successText="Send test again"
              errorText="Couldn't send. Try again"
              onClick={() => void sendTest()}
              disabled={!canWrite}
            />
          )}
          {!inTelegram && (
            <button type="button" disabled={!testedNow} onClick={() => setStep(2)} className={primary}>
              Continue to send
            </button>
          )}
        </div>
      </div>
    </div>
  );

  const sendStep = (
    <div className="space-y-4">
      <p className="text-base text-fg">
        This goes to <b className="font-label tabular-nums">{people(reach)}</b> in Telegram:{" "}
        {audiences.find((a) => a.value === audience)?.label.replace(/^./, (c) => c.toLowerCase())}. It can't be unsent.
      </p>
      {sendBlock && <Alert tone="warning">{sendBlock}</Alert>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={() => setStep(1)} className={secondary}>
          Back
        </button>
        {!inTelegram && (
          <button type="button" disabled={!canSend} onClick={() => setConfirming(true)} className={primary}>
            {sendLabel}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      <section aria-labelledby="composer-title" className="col-span-12 min-w-0 space-y-4 rounded-lg border border-line bg-surface p-4 lg:col-span-8">
        <div>
          <h2 id="composer-title" className="text-lg font-title text-fg">
            New announcement
          </h2>
          <p className="text-sm text-muted">Every message has a “Stop these messages” button</p>
        </div>
        <Stepper steps={STEPS} current={step} onStepChange={setStep} />
        <StepPanels current={step}>
          {writeStep}
          {testStep}
          {sendStep}
        </StepPanels>
      </section>
      <Preview text={text} />

      {confirming && (
        <ConfirmAction<{ id: number; recipients: number }>
          title="Send announcement"
          summary={
            <>
              This goes to <b>{n(reach)}</b> {reach === 1 ? "person" : "people"} in Telegram and can't be unsent. Ellie sends about 10 a second, so it takes about{" "}
              {Math.max(1, Math.round(reach / 10 / 60))} min. You can cancel it while it's going out.
            </>
          }
          confirmLabel={sendLabel}
          danger
          path="/api/broadcasts"
          body={{ text, audience }}
          onClose={() => {
            setConfirming(false);
            onDismissed();
          }}
          onDone={(out) => {
            setConfirming(false);
            setText("");
            setTested(null);
            setTestError(null);
            setStep(0);
            onSent(out.recipients);
          }}
        />
      )}
    </>
  );
}
