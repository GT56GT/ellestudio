import { CirclePause, OctagonAlert } from "lucide-react";
import { cn } from "@/lib/cn";

const button = "inline-flex h-11 shrink-0 items-center justify-center rounded-sm px-4 text-base font-label outline-hidden focus-visible:ring-2 focus-visible:ring-brand";

// The emergency switch. It stands apart from the limits: pausing needs no Save, and saving the
// limits never changes it. While paused the card is tinted and says so in words and an icon,
// not colour alone.
export function PauseCard({ paused, onPause, onResume }: { paused: boolean; onPause: () => void; onResume: () => void }) {
  const Icon = paused ? CirclePause : OctagonAlert;
  return (
    <section
      aria-labelledby="pause-title"
      className={cn(
        "col-span-12 flex min-w-0 flex-col gap-4 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between",
        paused ? "border-line bg-warning-tint text-warning-on-tint" : "border-line bg-surface text-fg",
      )}
    >
      <div className="flex min-w-0 gap-3">
        <Icon aria-hidden className="mt-0.5 size-5 shrink-0" />
        <div className="min-w-0">
          <h2 id="pause-title" className="text-lg font-title">
            {paused ? "Voice work is paused" : "Emergency pause"}
          </h2>
          <p className={cn("text-base", !paused && "text-muted")}>
            {paused
              ? "Nobody can start a reading, transcription or new voice. People see “Ellie is taking a short break” and aren't charged."
              : "Stops all new voice work at once, for example during a Cartesia incident. Menus and settings keep working."}
          </p>
        </div>
      </div>
      {paused ? (
        <button type="button" onClick={onResume} className={cn(button, "bg-action text-on-action")}>
          Resume voice work
        </button>
      ) : (
        <button type="button" onClick={onPause} className={cn(button, "border border-input text-danger hover:bg-danger-tint")}>
          Pause voice work
        </button>
      )}
    </section>
  );
}
