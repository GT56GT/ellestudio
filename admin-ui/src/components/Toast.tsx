import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { VelocityToast, type VelocityToastVariant } from "@/components/ui/velocity-toast";

export type ToastTone = VelocityToastVariant;
export type Notify = (message: string, tone?: ToastTone) => void;

// Outside a provider the hook does nothing, so a component can be rendered on its own.
const ToastContext = createContext<Notify>(() => {});

// useToast returns the function that shows a short notice. Replaces the old Flash banner.
export function useToast(): Notify {
  return useContext(ToastContext);
}

interface Shown {
  id: number;
  message: string;
  tone: ToastTone;
  open: boolean;
}

// An error stays longer: it often needs reading twice.
const DURATION: Record<ToastTone, number> = { success: 4000, info: 4000, error: 8000 };

// ToastProvider shows one toast at a time; the newest replaces the last. Errors go through
// an assertive live region and the rest through a polite one, each always in the page.
export function ToastProvider({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState<Shown | null>(null);
  const seq = useRef(0);

  const notify = useCallback<Notify>((message, tone = "success") => {
    setShown({ id: ++seq.current, message, tone, open: true });
  }, []);
  const close = useCallback((id: number) => {
    setShown((s) => (s && s.id === id ? { ...s, open: false } : s));
  }, []);

  const polite = shown && shown.tone !== "error" ? shown : null;
  const assertive = shown && shown.tone === "error" ? shown : null;
  return (
    <ToastContext.Provider value={notify}>
      {children}
      <VelocityToast
        open={!!polite?.open}
        toastKey={polite?.id}
        message={polite?.message ?? ""}
        variant={polite?.tone === "info" ? "info" : "success"}
        duration={polite ? DURATION[polite.tone] : undefined}
        onDismiss={() => polite && close(polite.id)}
      />
      <VelocityToast
        open={!!assertive?.open}
        toastKey={assertive?.id}
        message={assertive?.message ?? ""}
        variant="error"
        duration={DURATION.error}
        onDismiss={() => assertive && close(assertive.id)}
      />
    </ToastContext.Provider>
  );
}
