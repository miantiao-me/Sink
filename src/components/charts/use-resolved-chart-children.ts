import { type ReactNode, useMemo } from "react";
import { resolveLazyChartChildren } from "./chart-child-passthrough";

/**
 * Chart children ready to be sorted into layers by component. Every chart that
 * looks at its children's types needs this, or it can't tell them apart when
 * they were written in a Server Component.
 */
export function useResolvedChartChildren(children: ReactNode): ReactNode {
  return useMemo(() => resolveLazyChartChildren(children), [children]);
}
