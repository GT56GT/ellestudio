// After a deploy, a tab that is already open still holds the old entry chunk, and the screens it
// has not visited yet point at chunk names that no longer exist. Vite fires `vite:preloadError`
// when such a dynamic import fails. Reloading once picks up the new build. The flag in
// sessionStorage makes it once per tab: if the chunk is still missing after the reload, the error
// goes on to UpdateBoundary, which asks the admin to reload by hand. No sessionStorage (blocked
// storage) means no automatic reload, so it can never loop.
export const RELOAD_KEY = "ellie-reloaded-after-update";

function alreadyReloaded(): boolean {
  try {
    if (sessionStorage.getItem(RELOAD_KEY) !== null) return true;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
    return false;
  } catch {
    return true;
  }
}

export function reloadOnceOnPreloadError(reload: () => void = () => window.location.reload()): () => void {
  const on = () => {
    if (!alreadyReloaded()) reload();
  };
  window.addEventListener("vite:preloadError", on);
  return () => window.removeEventListener("vite:preloadError", on);
}
