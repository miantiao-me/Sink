export const UTM_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
] as const;

export type UtmParamKey = (typeof UTM_KEYS)[number];
export type UtmParams = Record<UtmParamKey, string>;

export function extractUtmParams(rawUrl: string): UtmParams {
  const empty: UtmParams = {
    utm_source: "",
    utm_medium: "",
    utm_campaign: "",
    utm_term: "",
    utm_content: "",
  };
  try {
    const parsed = new URL(rawUrl.trim());
    for (const key of UTM_KEYS) {
      empty[key] = parsed.searchParams.get(key) ?? "";
    }
    return empty;
  } catch {
    return empty;
  }
}

export function applyUtmParam(
  rawUrl: string,
  key: UtmParamKey,
  value: string
): string {
  try {
    const parsed = new URL(rawUrl.trim());
    const trimmed = value.trim();
    if (trimmed) parsed.searchParams.set(key, trimmed);
    else parsed.searchParams.delete(key);
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

const TRACKING_PARAM_EXACT = new Set([
  "fbclid",
  "gclid",
  "gbraid",
  "wbraid",
  "dclid",
  "msclkid",
  "yclid",
  "twclid",
  "ttclid",
  "li_fat_id",
  "mc_cid",
  "mc_eid",
  "igshid",
  "igsh",
  "si",
  "spm",
  "scm",
  "ref_src",
  "ref_url",
  "mkt_tok",
  "_hsenc",
  "_hsmi",
]);

const TRACKING_PARAM_PREFIXES = [
  "utm_",
  "hsa_",
  "pk_",
  "mtm_",
  "matomo_",
  "ga_",
] as const;

export function stripTrackingParams(rawUrl: string): {
  cleanedUrl: string;
  removedCount: number;
} {
  try {
    const parsed = new URL(rawUrl.trim());
    const keys = [...parsed.searchParams.keys()];
    let removedCount = 0;
    for (const key of keys) {
      const lower = key.trim().toLowerCase();
      if (
        TRACKING_PARAM_EXACT.has(lower) ||
        TRACKING_PARAM_PREFIXES.some((prefix) => lower.startsWith(prefix))
      ) {
        parsed.searchParams.delete(key);
        removedCount += 1;
      }
    }
    return {
      cleanedUrl: removedCount > 0 ? parsed.toString() : rawUrl,
      removedCount,
    };
  } catch {
    return { cleanedUrl: rawUrl, removedCount: 0 };
  }
}
