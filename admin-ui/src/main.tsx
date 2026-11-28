import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { Providers } from "@/app/providers";
import { loadTelegram } from "@/lib/telegram";
import "./styles/globals.css";
import "./styles.css";

// Read before App clears the launch hash.
void loadTelegram();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Providers>
      <App />
    </Providers>
  </StrictMode>,
);
