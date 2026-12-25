"use client";

import type { ShaderRevealLightProps } from "./light";

/** The GL canvas, absolutely placed and out of the way of the pointer. */
export function SurfaceCanvas({
  left,
  top,
  width,
  height,
  dpr,
  blend,
  slot,
  onCanvas,
}: {
  left: number;
  top: number;
  width: number;
  height: number;
  dpr: number;
  blend: ShaderRevealLightProps["blend"];
  slot: string;
  onCanvas: (canvas: HTMLCanvasElement | null) => void;
}) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute"
      data-slot={slot}
      style={{ left, top, width, height, mixBlendMode: blend }}
    >
      <canvas
        className="block size-full"
        height={Math.round(height * dpr)}
        ref={onCanvas}
        width={Math.round(width * dpr)}
      />
    </div>
  );
}

export function stripUndefined<T extends object>(obj: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(obj).filter(([, v]) => v !== undefined)
  ) as Partial<T>;
}
