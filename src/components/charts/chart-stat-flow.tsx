"use client";

import NumberFlow from "@number-flow/react";
import { type ReactNode, useMemo, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

/** Subset of `Intl.NumberFormatOptions` supported by NumberFlow */
export interface ChartStatFlowFormat {
  notation?: "standard" | "compact";
  compactDisplay?: "short" | "long";
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
  minimumIntegerDigits?: number;
  minimumSignificantDigits?: number;
  maximumSignificantDigits?: number;
  style?: "decimal" | "percent" | "currency";
  currency?: string;
  currencyDisplay?: "symbol" | "narrowSymbol" | "code" | "name";
  unit?: string;
  unitDisplay?: "short" | "long" | "narrow";
}

export const defaultChartStatFlowFormat: ChartStatFlowFormat = {
  notation: "standard",
  maximumFractionDigits: 0,
};

function formatStatValue(
  value: number,
  formatOptions: ChartStatFlowFormat,
  prefix?: string,
  suffix?: string
): string {
  const formatted = new Intl.NumberFormat(undefined, formatOptions).format(
    value
  );
  return `${prefix ?? ""}${formatted}${suffix ?? ""}`;
}

const NUMBER_FLOW_TAG = "number-flow-react";

function subscribeNumberFlowElement(onChange: () => void) {
  if (typeof customElements === "undefined") {
    return () => undefined;
  }
  let cancelled = false;
  customElements.whenDefined(NUMBER_FLOW_TAG).then(() => {
    if (!cancelled) {
      onChange();
    }
  });
  return () => {
    cancelled = true;
  };
}

const getNumberFlowElementReady = () =>
  typeof customElements !== "undefined" &&
  Boolean(customElements.get(NUMBER_FLOW_TAG));

/** The server never has the element, so hydration always starts from `false`. */
const getNumberFlowElementReadyOnServer = () => false;

/**
 * Whether `<number-flow-react>` is registered. Hydration-safe: the first
 * client render matches the server (plain text), then switches to NumberFlow.
 * Reading `customElements` in initial state made pages with several
 * server-rendered stat flows (pie / ring centres) fail to hydrate.
 */
export function useNumberFlowElementReady(): boolean {
  return useSyncExternalStore(
    subscribeNumberFlowElement,
    getNumberFlowElementReady,
    getNumberFlowElementReadyOnServer
  );
}

export interface ChartStatFlowProps {
  value: number;
  label: string;
  formatOptions?: ChartStatFlowFormat;
  prefix?: string;
  suffix?: string;
  valueClassName?: string;
  labelClassName?: string;
  icon?: ReactNode;
}

/**
 * Shared value + label stack using NumberFlow (same layout as pie / ring centers).
 * Parent should provide flex alignment and sizing when needed.
 */
export function ChartStatFlow({
  value,
  label,
  formatOptions = defaultChartStatFlowFormat,
  prefix,
  suffix,
  valueClassName = "text-2xl font-bold",
  labelClassName = "text-xs",
  icon,
}: ChartStatFlowProps) {
  const numberFlowReady = useNumberFlowElementReady();
  const staticValue = useMemo(
    () => formatStatValue(value, formatOptions, prefix, suffix),
    [value, formatOptions, prefix, suffix]
  );

  return (
    <>
      {icon ? (
        <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-muted/50">
          {icon}
        </div>
      ) : null}
      <span className={cn("text-foreground tabular-nums", valueClassName)}>
        {numberFlowReady ? (
          <NumberFlow
            format={formatOptions}
            isolate
            prefix={prefix}
            suffix={suffix}
            value={value}
            willChange
          />
        ) : (
          staticValue
        )}
      </span>
      <span className={cn("mt-0.5 text-chart-label", labelClassName)}>
        {label}
      </span>
    </>
  );
}

ChartStatFlow.displayName = "ChartStatFlow";
