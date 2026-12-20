"use client";

import { useEffect, useRef } from "react";

/**
 * Keys drawn in the previous commit (`null` before the first one). Shapes
 * whose key is missing from it appeared through a data change, so they can
 * grow in from their origin while the rest morph from where they were.
 */
export function useDrawnKeys(keys: readonly string[]): Set<string> | null {
  const drawnRef = useRef<Set<string> | null>(null);
  useEffect(() => {
    drawnRef.current = new Set(keys);
  }, [keys]);
  return drawnRef.current;
}
