import { isValidDestinationURL, normalizeTags } from "../formatters";
import type { LinkPayload, SinkLink } from "./types";

export const LINK_PASSWORD_MASK_PREFIX = "__SINK_MASKED__";
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/i;
export const MAX_SLUG_LENGTH = 2048;
export const DEFAULT_MAX_URL_LENGTH = 16_384;
const RESERVED_SLUGS = new Set(["dashboard"]);

export interface LinkGlobalDefaults {
  disableOg?: boolean;
  redirectWithQuery?: boolean;
}

export interface GeoRedirectEntry {
  country: string;
  url: string;
}

export interface LinkEditorFields {
  url: string;
  slug: string;
  domain: string;
  comment: string;
  tags: string[];
  redirectWithQuery: boolean;
  cloaking: boolean;
  disableOg: boolean;
  proxy: boolean;
  unsafe: boolean;
  hasExpiration: boolean;
  expirationDate: Date;
  hasPassword: boolean;
  passwordInput: string;
  title: string;
  description: string;
  image: string;
  favicon: string;
  apple: string;
  google: string;
  geoEntries: GeoRedirectEntry[];
}

export type EditorValidationTarget =
  | "url"
  | "slug"
  | "tag"
  | "expiration"
  | "password"
  | "og"
  | "redirects"
  | "form";

export interface EditorValidationError {
  kind: EditorValidationTarget;
  message: string;
}

export function createInitialEditorFields(
  existing?: SinkLink | null,
  prefillUrl?: string,
  defaults?: LinkGlobalDefaults
): LinkEditorFields {
  const defaultExpiration = new Date(Date.now() + 7 * 86_400_000);
  const hasExistingExp = Boolean(existing?.expiration && existing.expiration > 0);
  const defaultDisableOg = defaults?.disableOg ?? false;
  const defaultRedirectWithQuery = defaults?.redirectWithQuery ?? false;
  const geoEntries: GeoRedirectEntry[] = existing?.geo
    ? Object.entries(existing.geo)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([country, url]) => ({ country, url }))
    : [];

  return {
    url: existing?.url ?? prefillUrl ?? "",
    slug: existing?.slug ?? "",
    domain: existing?.domain ?? "",
    comment: existing?.comment ?? "",
    tags: existing?.tags ? [...existing.tags] : [],
    redirectWithQuery: existing?.redirectWithQuery ?? defaultRedirectWithQuery,
    cloaking: existing?.cloaking ?? false,
    disableOg: existing?.disableOg ?? defaultDisableOg,
    proxy: existing?.proxy ?? false,
    unsafe: existing?.unsafe ?? false,
    hasExpiration: hasExistingExp,
    expirationDate: hasExistingExp
      ? new Date((existing!.expiration as number) * 1000)
      : defaultExpiration,
    hasPassword: Boolean(existing?.password && existing.password.length > 0),
    passwordInput: "",
    title: existing?.title ?? "",
    description: existing?.description ?? "",
    image: existing?.image ?? "",
    favicon: existing?.favicon ?? "",
    apple: existing?.apple ?? "",
    google: existing?.google ?? "",
    geoEntries,
  };
}

function nilIfEmpty(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function isValidSlugFormat(slug: string): boolean {
  const trimmed = slug.trim();
  if (!trimmed || trimmed.length > MAX_SLUG_LENGTH) return false;
  return SLUG_PATTERN.test(trimmed);
}

export function isReservedSlug(slug: string): boolean {
  return RESERVED_SLUGS.has(slug.trim().toLowerCase());
}

export function isValidFaviconValue(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed.length > 128) return false;
  if (trimmed.startsWith("/")) return !trimmed.startsWith("//");
  return isValidDestinationURL(trimmed);
}

export function normalizeGeoEntries(
  entries: GeoRedirectEntry[]
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const entry of entries) {
    const code = entry.country.trim().toUpperCase();
    const url = entry.url.trim();
    if (/^[A-Z]{2}$/.test(code) && isValidDestinationURL(url)) {
      out[code] = url;
    }
  }
  return out;
}

export function validateGeoEntries(
  entries: GeoRedirectEntry[]
): string | null {
  const seen = new Set<string>();
  for (const entry of entries) {
    const code = entry.country.trim().toUpperCase();
    const url = entry.url.trim();
    if (!code && !url) continue;
    if (!/^[A-Z]{2}$/.test(code)) {
      return `Use a 2-letter ISO country code (e.g. US, JP) instead of "${entry.country.trim() || "empty"}".`;
    }
    if (!isValidDestinationURL(url)) {
      return `Enter a valid destination URL for ${code}.`;
    }
    if (seen.has(code)) {
      return `Duplicate geo redirect rule for ${code}.`;
    }
    seen.add(code);
  }
  return null;
}

/**
 * Validates editor fields against Sink/Slite's LinkFieldsSchema before submission
 * so users get targeted inline feedback instead of opaque HTTP 400 errors.
 */
export function validateEditorFields(
  fields: LinkEditorFields,
  options?: {
    existing?: SinkLink | null;
    maxUrlLength?: number;
    nowSec?: number;
  }
): EditorValidationError | null {
  const existing = options?.existing ?? null;
  const isEditing = Boolean(existing);
  const maxUrlLength = options?.maxUrlLength ?? DEFAULT_MAX_URL_LENGTH;
  const nowSec = options?.nowSec ?? Math.floor(Date.now() / 1000);

  const trimmedUrl = fields.url.trim();
  if (!isValidDestinationURL(trimmedUrl)) {
    return {
      kind: "url",
      message: "Enter a valid URL starting with http:// or https://.",
    };
  }
  if (trimmedUrl.length > maxUrlLength) {
    return {
      kind: "url",
      message: `URL must not exceed ${maxUrlLength.toLocaleString("en-US")} characters.`,
    };
  }

  if (!isEditing) {
    const trimmedSlug = fields.slug.trim();
    if (trimmedSlug.length > 0) {
      if (!isValidSlugFormat(trimmedSlug)) {
        return {
          kind: "slug",
          message:
            "Slug can only contain letters, numbers, and single hyphens between them.",
        };
      }
      if (isReservedSlug(trimmedSlug)) {
        return {
          kind: "slug",
          message: `"${trimmedSlug}" is reserved by Sink. Choose another slug.`,
        };
      }
    }
  }

  if (fields.comment.trim().length > 2048) {
    return { kind: "form", message: "Comment must be 2,048 characters or less." };
  }

  if (fields.hasExpiration) {
    const expSec = Math.floor(fields.expirationDate.getTime() / 1000);
    if (expSec <= nowSec) {
      return {
        kind: "expiration",
        message:
          "Expiration must be in the future. Pick a future date or turn off expiration.",
      };
    }
  }

  if (fields.hasPassword) {
    const hadPassword = Boolean(existing?.password && existing.password.length > 0);
    const trimmedPassword = fields.passwordInput.trim();
    if (!hadPassword && trimmedPassword.length === 0) {
      return {
        kind: "password",
        message: "Enter a password or turn off password protection.",
      };
    }
    if (trimmedPassword.length > 128) {
      return {
        kind: "password",
        message: "Password must be 128 characters or less.",
      };
    }
    if (trimmedPassword.startsWith(LINK_PASSWORD_MASK_PREFIX)) {
      return {
        kind: "password",
        message: "Choose a different password.",
      };
    }
  }

  if (fields.title.trim().length > 256) {
    return { kind: "og", message: "OpenGraph title must be 256 characters or less." };
  }
  if (fields.description.trim().length > 2048) {
    return {
      kind: "og",
      message: "OpenGraph description must be 2,048 characters or less.",
    };
  }
  if (fields.image.trim().length > 128) {
    return {
      kind: "og",
      message: "Cover image URL must be 128 characters or less (or upload directly).",
    };
  }
  const trimmedFavicon = fields.favicon.trim();
  if (trimmedFavicon && !isValidFaviconValue(trimmedFavicon)) {
    return {
      kind: "og",
      message:
        "Favicon must be an http(s) URL or /relative path up to 128 characters.",
    };
  }

  const trimmedApple = fields.apple.trim();
  if (trimmedApple && !isValidDestinationURL(trimmedApple)) {
    return {
      kind: "redirects",
      message: "App Store (iOS) redirect must be a valid http(s) URL.",
    };
  }
  const trimmedGoogle = fields.google.trim();
  if (trimmedGoogle && !isValidDestinationURL(trimmedGoogle)) {
    return {
      kind: "redirects",
      message: "Google Play (Android) redirect must be a valid http(s) URL.",
    };
  }

  const geoErr = validateGeoEntries(fields.geoEntries);
  if (geoErr) {
    return { kind: "redirects", message: geoErr };
  }

  return null;
}

/**
 * Mirrors Sink & Slite's official LinkFieldsSchema & link-form semantics:
 * - Omit redirectWithQuery / disableOg when matching global instance defaults so
 *   future global changes keep applying.
 * - Omit `unsafe` on create (and when changing URL without marking unsafe) so
 *   server-side Safe Browsing detection is never bypassed.
 * - Edit password: when switch is OFF and link had a password, send "" to clear;
 *   when switch is ON, send trimmed non-empty input to replace or omit to keep.
 * - Preserve user slug case on create for `caseSensitive` deployments (case-insensitive
 *   servers normalize automatically).
 */
export function buildLinkPayload(
  fields: LinkEditorFields,
  existing?: SinkLink | null,
  defaults?: LinkGlobalDefaults
): LinkPayload {
  const isEditing = Boolean(existing);
  const trimmedUrl = fields.url.trim();
  const trimmedSlug = fields.slug.trim();
  const normalizedGeo = normalizeGeoEntries(fields.geoEntries);
  const hadGeo = Boolean(existing?.geo && Object.keys(existing.geo).length > 0);
  const defaultDisableOg = defaults?.disableOg ?? false;
  const defaultRedirectWithQuery = defaults?.redirectWithQuery ?? false;

  const urlChanged = isEditing && trimmedUrl !== existing!.url;
  const unsafePayload = fields.unsafe
    ? true
    : isEditing && !urlChanged && existing?.unsafe
      ? false
      : undefined;

  const payload: LinkPayload = {
    url: trimmedUrl,
    slug: isEditing ? existing!.slug : nilIfEmpty(trimmedSlug),
    domain: nilIfEmpty(fields.domain),
    comment: nilIfEmpty(fields.comment),
    tags: normalizeTags(fields.tags),
    expiration: fields.hasExpiration
      ? Math.floor(fields.expirationDate.getTime() / 1000)
      : undefined,
    title: nilIfEmpty(fields.title),
    description: nilIfEmpty(fields.description),
    image: nilIfEmpty(fields.image),
    favicon: nilIfEmpty(fields.favicon),
    apple: nilIfEmpty(fields.apple),
    google: nilIfEmpty(fields.google),
    cloaking: fields.cloaking,
    redirectWithQuery:
      fields.redirectWithQuery === defaultRedirectWithQuery
        ? undefined
        : fields.redirectWithQuery,
    disableOg:
      fields.disableOg === defaultDisableOg ? undefined : fields.disableOg,
    proxy: fields.proxy,
    unsafe: unsafePayload,
    geo:
      Object.keys(normalizedGeo).length > 0
        ? normalizedGeo
        : isEditing && hadGeo
          ? {}
          : undefined,
  };

  const hadPassword = Boolean(existing?.password && existing.password.length > 0);
  const trimmedPassword = fields.passwordInput.trim();
  if (isEditing) {
    if (!fields.hasPassword) {
      if (hadPassword) payload.password = "";
    } else if (trimmedPassword.length > 0) {
      payload.password = trimmedPassword;
    }
  } else if (fields.hasPassword && trimmedPassword.length > 0) {
    payload.password = trimmedPassword;
  }

  return payload;
}

export function isEditorDirty(
  fields: LinkEditorFields,
  initial: LinkEditorFields,
  isEditing: boolean,
  tagDraft = ""
): boolean {
  if (tagDraft.trim().length > 0) return true;
  if (isEditing && fields.hasPassword && fields.passwordInput.trim().length > 0) {
    return true;
  }
  if (
    fields.url !== initial.url ||
    fields.slug !== initial.slug ||
    fields.domain !== initial.domain ||
    fields.comment !== initial.comment ||
    fields.redirectWithQuery !== initial.redirectWithQuery ||
    fields.cloaking !== initial.cloaking ||
    fields.disableOg !== initial.disableOg ||
    fields.proxy !== initial.proxy ||
    fields.unsafe !== initial.unsafe ||
    fields.hasExpiration !== initial.hasExpiration ||
    fields.hasPassword !== initial.hasPassword ||
    fields.title !== initial.title ||
    fields.description !== initial.description ||
    fields.image !== initial.image ||
    fields.favicon !== initial.favicon ||
    fields.apple !== initial.apple ||
    fields.google !== initial.google
  ) {
    return true;
  }
  if (
    fields.hasExpiration &&
    Math.floor(fields.expirationDate.getTime() / 1000) !==
      Math.floor(initial.expirationDate.getTime() / 1000)
  ) {
    return true;
  }
  if (fields.tags.length !== initial.tags.length) return true;
  if (fields.tags.some((t, i) => t !== initial.tags[i])) return true;

  if (fields.geoEntries.length !== initial.geoEntries.length) return true;
  return fields.geoEntries.some(
    (entry, i) =>
      entry.country !== initial.geoEntries[i]?.country ||
      entry.url !== initial.geoEntries[i]?.url
  );
}
