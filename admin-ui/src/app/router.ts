import { useEffect, useState } from "react";

// Hash routes keep deep links working without server rewrites, and leave the
// query string to Telegram.
export interface Route {
  path: string;
  params: URLSearchParams;
}

function read(): Route {
  const raw = window.location.hash.replace(/^#/, "") || "/";
  const [path, query = ""] = raw.split("?");
  return { path: path || "/", params: new URLSearchParams(query) };
}

// history.replaceState changes the URL without firing hashchange, so replaceHash announces it.
const REPLACED = "routereplaced";

export function useRoute() {
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => setRoute(read());
    window.addEventListener("hashchange", on);
    window.addEventListener(REPLACED, on);
    // The URL may have changed between the first render and this effect.
    on();
    return () => {
      window.removeEventListener("hashchange", on);
      window.removeEventListener(REPLACED, on);
    };
  }, []);
  return route;
}

// replaceHash swaps the current hash without adding a history entry, and keeps useRoute in step.
export function replaceHash(path: string) {
  window.history.replaceState(null, "", `${window.location.pathname}#${path}`);
  window.dispatchEvent(new Event(REPLACED));
}

export function go(path: string) {
  window.location.hash = path;
}
