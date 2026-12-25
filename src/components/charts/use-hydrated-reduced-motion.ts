import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

const getSnapshot = () => window.matchMedia(QUERY).matches;

/** The server can't know the setting, so hydration always starts from `false`. */
const getServerSnapshot = () => false;

/**
 * Whether the user prefers reduced motion. Use it instead of Motion's
 * `useReducedMotion` where the setting changes which elements render: that hook
 * already knows the answer on the first client render, so markup drawn on the
 * server fails to hydrate.
 */
export function useHydratedReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
