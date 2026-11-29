import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { Providers } from "@/app/providers";
import { isTelegram, loadTelegram } from "@/lib/telegram";
import { applySavedTheme } from "@/lib/theme-choice";
import { reloadOnceOnPreloadError } from "@/lib/reload";
import "./styles/globals.css";

// Read before App clears the launch hash.
void loadTelegram();

// The browser's saved light/dark choice, before the first paint. Inside Telegram the theme
// comes from themeParams instead.
applySavedTheme(isTelegram());

// A stale chunk after a deploy: reload once to pick up the new build.
reloadOnceOnPreloadError();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Providers>
      <App />
    </Providers>
  </StrictMode>,
);
