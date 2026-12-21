import { getShareExtensionKey } from "expo-share-intent";

/**
 * Normalizes incoming system deep links:
 * - Prevents unmatched-route errors for Share Extension `sink://dataUrl=...`
 *   (returns `null` on warm launch so the active tab is not reset).
 * - Routes `sink://connect?url=...&token=...` (with or without scheme prefix)
 *   into `/add-instance`.
 */
export function redirectSystemPath({
  path,
  initial,
}: {
  path: string | null;
  initial: boolean;
}): string | null {
  try {
    if (!path) return initial ? "/" : null;

    if (path.includes(`dataUrl=${getShareExtensionKey()}`)) {
      return initial ? "/" : null;
    }

    const stripped = path.replace(/^sink:\/\//i, "").replace(/^\/+/, "");
    if (
      stripped === "connect" ||
      stripped.startsWith("connect?") ||
      stripped.startsWith("connect/")
    ) {
      const queryIdx = stripped.indexOf("?");
      const query = queryIdx >= 0 ? stripped.slice(queryIdx) : "";
      return `/add-instance${query}`;
    }

    return path;
  } catch {
    return initial ? "/" : null;
  }
}
