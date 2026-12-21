import * as Clipboard from "expo-clipboard";

let lastAppCopiedText: string | null = null;
let lastAppCopyAt = 0;

/**
 * Writes text to the system clipboard and records it as app-originated so
 * clipboard probing never prompts the user to shorten links they just copied here.
 */
export async function copyAppText(text: string): Promise<void> {
  lastAppCopiedText = text.trim();
  lastAppCopyAt = Date.now();
  await Clipboard.setStringAsync(text);
}

export function isRecentAppClipboardWrite(windowMs = 1500): boolean {
  return Date.now() - lastAppCopyAt < windowMs;
}

export function isAppCopiedText(text: string): boolean {
  return Boolean(lastAppCopiedText && text.trim() === lastAppCopiedText);
}
