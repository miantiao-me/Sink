"use client";

import { cn } from "@/lib/utils";
import { type GlobeView, useGlobe } from "./globe-context";

const POSITION_CLASS = {
  "top-left": "top-3 left-3",
  "top-right": "top-3 right-3",
  "bottom-left": "bottom-3 left-3",
  "bottom-right": "bottom-3 right-3",
} as const;

export type GlobeControlPosition = keyof typeof POSITION_CLASS;

const GROUP_CLASS =
  "absolute z-10 flex rounded-full border border-border bg-background/80 p-0.5 shadow-xs backdrop-blur-sm";

const BUTTON_CLASS =
  "relative inline-flex h-7 min-w-7 cursor-pointer pointer-coarse:h-9 pointer-coarse:min-w-9 touch-manipulation items-center justify-center rounded-full px-2.5 font-medium text-[12px] outline-none transition-[color,background-color,scale] duration-150 ease-out focus-visible:outline-2 focus-visible:outline-foreground/40 focus-visible:outline-offset-2 active:scale-[0.96] disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none";

export interface GlobeViewToggleProps {
  /** Default: "top-left" */
  position?: GlobeControlPosition;
  /** Button labels. Default: { globe: "Globe", flat: "Map" } */
  labels?: Partial<Record<GlobeView, string>>;
  className?: string;
}

/** Globe / Map segmented toggle overlaid on the chart. */
export function GlobeViewToggle({
  position = "top-left",
  labels,
  className,
}: GlobeViewToggleProps) {
  const { view, setView } = useGlobe();
  const options: GlobeView[] = ["globe", "flat"];
  const text = { globe: "Globe", flat: "Map", ...labels };
  return (
    <fieldset
      aria-label="Map view"
      className={cn(GROUP_CLASS, POSITION_CLASS[position], className)}
    >
      {options.map((option) => {
        const pressed = option === view;
        return (
          <button
            aria-pressed={pressed}
            className={cn(
              BUTTON_CLASS,
              pressed
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
            key={option}
            onClick={() => setView(option)}
            type="button"
          >
            {text[option]}
          </button>
        );
      })}
    </fieldset>
  );
}

GlobeViewToggle.displayName = "GlobeViewToggle";

export interface GlobeZoomControlsProps {
  /** Default: "bottom-right" */
  position?: GlobeControlPosition;
  /** Zoom factor per click. Default: 1.5 */
  step?: number;
  /** Show the reset button (only while zoomed). Default: true */
  showReset?: boolean;
  className?: string;
}

function ZoomIcon({ kind }: { kind: "in" | "out" | "reset" }) {
  return (
    <svg
      aria-hidden="true"
      className="size-3.5"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeWidth={1.75}
      viewBox="0 0 16 16"
    >
      {kind === "reset" ? (
        <path d="M3 8a5 5 0 1 0 1.5-3.5M3 2.5v2.5h2.5" />
      ) : (
        <path d={kind === "in" ? "M3 8h10M8 3v10" : "M3 8h10"} />
      )}
    </svg>
  );
}

/** Zoom in / out / reset buttons; work in both the globe and flat views. */
export function GlobeZoomControls({
  position = "bottom-right",
  step = 1.5,
  showReset = true,
  className,
}: GlobeZoomControlsProps) {
  const { zoom, zoomMin, zoomMax, zoomIn, zoomOut, resetZoom, isZoomed } =
    useGlobe();
  return (
    <fieldset
      aria-label="Zoom"
      className={cn(GROUP_CLASS, POSITION_CLASS[position], className)}
    >
      {showReset && isZoomed && (
        <button
          aria-label="Reset zoom"
          className={cn(
            BUTTON_CLASS,
            "px-0 text-muted-foreground hover:text-foreground"
          )}
          onClick={resetZoom}
          type="button"
        >
          <ZoomIcon kind="reset" />
        </button>
      )}
      <button
        aria-label="Zoom out"
        className={cn(
          BUTTON_CLASS,
          "px-0 text-muted-foreground hover:text-foreground"
        )}
        disabled={zoom <= zoomMin + 0.001 && !isZoomed}
        onClick={() => zoomOut(step)}
        type="button"
      >
        <ZoomIcon kind="out" />
      </button>
      <button
        aria-label="Zoom in"
        className={cn(
          BUTTON_CLASS,
          "px-0 text-muted-foreground hover:text-foreground"
        )}
        disabled={zoom >= zoomMax - 0.001}
        onClick={() => zoomIn(step)}
        type="button"
      >
        <ZoomIcon kind="in" />
      </button>
    </fieldset>
  );
}

GlobeZoomControls.displayName = "GlobeZoomControls";
