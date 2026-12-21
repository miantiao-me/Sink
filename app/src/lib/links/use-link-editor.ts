import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { copyAppText } from "../clipboard";
import {
  buildLinkPayload,
  createInitialEditorFields,
  isEditorDirty,
  isReservedSlug,
  isValidSlugFormat,
  validateEditorFields,
  type EditorValidationError,
  type LinkEditorFields,
} from "../api/payload";
import { APIError, isAbortError, type SinkLink } from "../api/types";
import {
  buildShortURL,
  generateRandomSlug,
  isValidDestinationURL,
  stripUrlQuery,
  validateNewTag,
} from "../formatters";
import { useSession } from "../session/provider";
import { useLinksStore } from "./provider";

export type EditorFieldError = EditorValidationError;

export type EditorBusyTask =
  | "idle"
  | "saving"
  | "aiSlug"
  | "aiOg"
  | "uploadImage"
  | "uploadFavicon";

/** Explicit editor state machine: editing (idle|task) or post-create success. */
export type EditorPhase =
  | {
      status: "editing";
      busy: EditorBusyTask;
      error: EditorFieldError | null;
    }
  | {
      status: "created";
      link: SinkLink;
    };

const UPLOAD_MIME_ALLOWLIST = {
  image: new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]),
  favicon: new Set([
    "image/png",
    "image/jpeg",
    "image/webp",
    "image/x-icon",
    "image/vnd.microsoft.icon",
  ]),
} as const;

const UPLOAD_MAX_BYTES = {
  image: 5 * 1024 * 1024,
  favicon: 1024 * 1024,
} as const;

function getDeviceLocale(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale || undefined;
  } catch {
    return undefined;
  }
}

export function useLinkEditor({
  id,
  slug,
  prefillUrl,
  onEdited,
  onToast,
}: {
  id?: string;
  slug?: string;
  prefillUrl?: string;
  onEdited: () => void;
  onToast: (message: string, tone?: "default" | "error") => void;
}) {
  const {
    api,
    serverURL,
    disableOg,
    redirectWithQuery,
    instanceConfig,
    handleAuthFailure,
  } = useSession();
  const { findLinkById, findLinkBySlug, fetchLinkBySlug, upsertLocal } =
    useLinksStore();

  const globalDefaults = useMemo(
    () => ({ disableOg, redirectWithQuery }),
    [disableOg, redirectWithQuery]
  );

  const cachedExisting = useMemo(
    () =>
      (id ? findLinkById(id) : undefined) ??
      (slug ? findLinkBySlug(slug) : undefined),
    [findLinkById, findLinkBySlug, id, slug]
  );

  const [fetchedExisting, setFetchedExisting] = useState<SinkLink | null>(null);
  const [loadingExisting, setLoadingExisting] = useState(
    () => !cachedExisting && Boolean(slug)
  );
  const [loadFailed, setLoadFailed] = useState(false);
  const hydratedSlugRef = useRef<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const existing = cachedExisting ?? fetchedExisting ?? undefined;
  const isEditing = Boolean(existing || slug);

  const [baselineFields, setBaselineFields] = useState<LinkEditorFields>(() =>
    createInitialEditorFields(existing, prefillUrl, globalDefaults)
  );
  const [fields, setFields] = useState<LinkEditorFields>(baselineFields);
  const [tagDraft, setTagDraft] = useState("");
  const [duplicateLink, setDuplicateLink] = useState<SinkLink | null>(null);
  const [phase, setPhase] = useState<EditorPhase>({
    status: "editing",
    busy: "idle",
    error: null,
  });

  // When editing a link found via server search (outside paginated cache),
  // fetch its full record once by slug so all fields populate accurately.
  useEffect(() => {
    if (cachedExisting || !slug) {
      setLoadingExisting(false);
      setLoadFailed(false);
      return;
    }
    if (hydratedSlugRef.current === slug) return;
    const controller = new AbortController();
    setLoadingExisting(true);
    setLoadFailed(false);
    fetchLinkBySlug(slug, controller.signal).then((found) => {
      if (controller.signal.aborted || !mountedRef.current) return;
      hydratedSlugRef.current = slug;
      if (found) {
        const nextInitial = createInitialEditorFields(
          found,
          undefined,
          globalDefaults
        );
        setFetchedExisting(found);
        setBaselineFields(nextInitial);
        setFields(nextInitial);
      } else {
        setLoadFailed(true);
      }
      setLoadingExisting(false);
    });
    return () => controller.abort();
  }, [cachedExisting, fetchLinkBySlug, globalDefaults, slug]);

  // Debounced duplicate destination URL check via POST /api/link/search (Sink & Slite parity).
  const currentUrl = fields.url;
  useEffect(() => {
    if (!api || phase.status !== "editing") {
      setDuplicateLink(null);
      return;
    }
    const targetUrl = stripUrlQuery(currentUrl);
    if (!targetUrl) {
      setDuplicateLink(null);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const matches = await api.searchByExactUrl(
          targetUrl,
          controller.signal
        );
        if (controller.signal.aborted || !mountedRef.current) return;
        const ownSlug = existing?.slug?.toLowerCase();
        const found =
          matches.find((item) => item.slug.toLowerCase() !== ownSlug) ?? null;
        setDuplicateLink(found);
      } catch (err) {
        if (!isAbortError(err) && mountedRef.current) {
          setDuplicateLink(null);
        }
      }
    }, 350);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [api, currentUrl, existing?.slug, phase.status]);

  const dirty = useMemo(
    () => isEditorDirty(fields, baselineFields, isEditing, tagDraft),
    [baselineFields, fields, isEditing, tagDraft]
  );

  const clearErrorKind = useCallback((kind?: EditorFieldError["kind"]) => {
    setPhase((prev) => {
      if (prev.status !== "editing" || !prev.error) return prev;
      if (kind && prev.error.kind !== kind) return prev;
      return { ...prev, error: null };
    });
  }, []);

  const patchFields = useCallback((patch: Partial<LinkEditorFields>) => {
    setFields((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetForNew = useCallback(() => {
    const fresh = createInitialEditorFields(null, "", globalDefaults);
    setBaselineFields(fresh);
    setFields(fresh);
    setTagDraft("");
    setDuplicateLink(null);
    setPhase({ status: "editing", busy: "idle", error: null });
  }, [globalDefaults]);

  const addTagsBatch = useCallback(
    (rawInput?: string) => {
      const source = rawInput ?? tagDraft;
      const tokens = source
        .split(/[,\s]+/)
        .map((t) => t.trim())
        .filter(Boolean);

      if (tokens.length === 0) {
        setTagDraft("");
        return;
      }

      let nextTags = [...fields.tags];
      let firstError: string | null = null;
      for (const token of tokens) {
        const res = validateNewTag(token, nextTags);
        if (!res.ok) {
          firstError ??= res.error;
          break;
        }
        if (res.tag) {
          nextTags = [...nextTags, res.tag];
        }
      }

      if (nextTags.length !== fields.tags.length) {
        patchFields({ tags: nextTags });
      }
      if (firstError) {
        setPhase((prev) =>
          prev.status === "editing"
            ? { ...prev, error: { kind: "tag", message: firstError! } }
            : prev
        );
      } else {
        clearErrorKind("tag");
        setTagDraft("");
      }
    },
    [clearErrorKind, fields.tags, patchFields, tagDraft]
  );

  const removeTag = useCallback(
    (tag: string) => {
      clearErrorKind("tag");
      patchFields({ tags: fields.tags.filter((t) => t !== tag) });
    },
    [clearErrorKind, fields.tags, patchFields]
  );

  const randomizeSlug = useCallback(() => {
    Haptics.selectionAsync().catch(() => {});
    clearErrorKind("slug");
    const len = instanceConfig?.slugDefaultLength ?? 6;
    patchFields({ slug: generateRandomSlug(len) });
  }, [clearErrorKind, instanceConfig?.slugDefaultLength, patchFields]);

  const suggestAiSlug = useCallback(async () => {
    if (!api || phase.status !== "editing" || phase.busy !== "idle") return;
    const target = fields.url.trim();
    if (!target || !isValidDestinationURL(target)) {
      onToast("Enter a valid URL first for AI suggestion", "error");
      return;
    }
    setPhase({ status: "editing", busy: "aiSlug", error: null });
    try {
      const suggestion = await api.aiSlug(target);
      if (!mountedRef.current) return;
      patchFields({ slug: suggestion });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => {}
      );
    } catch (err) {
      if (!mountedRef.current) return;
      if (err instanceof APIError && err.code === "unauthorized") {
        handleAuthFailure();
      } else if (err instanceof APIError && err.statusCode === 501) {
        onToast("AI is not enabled on this instance");
      } else {
        onToast("AI slug unavailable — leave empty for auto");
      }
    } finally {
      if (mountedRef.current) {
        setPhase((prev) =>
          prev.status === "editing" ? { ...prev, busy: "idle" } : prev
        );
      }
    }
  }, [api, fields.url, handleAuthFailure, onToast, patchFields, phase]);

  const suggestAiOg = useCallback(async () => {
    if (!api || phase.status !== "editing" || phase.busy !== "idle") return;
    const target = fields.url.trim();
    if (!target || !isValidDestinationURL(target)) {
      onToast("Enter a valid destination URL first", "error");
      return;
    }
    setPhase({ status: "editing", busy: "aiOg", error: null });
    try {
      const og = await api.ogAi(target, getDeviceLocale());
      if (!mountedRef.current) return;
      if (!og.title && !og.description) {
        onToast("No metadata could be generated for this URL");
      } else {
        setFields((prev) => ({
          ...prev,
          title: og.title || prev.title,
          description: og.description || prev.description,
        }));
        Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success
        ).catch(() => {});
        onToast("OpenGraph metadata generated");
      }
    } catch (err) {
      if (!mountedRef.current) return;
      if (err instanceof APIError && err.code === "unauthorized") {
        handleAuthFailure();
      } else if (err instanceof APIError && err.statusCode === 501) {
        onToast("AI is not enabled on this instance");
      } else {
        onToast("AI metadata unavailable on this instance", "error");
      }
    } finally {
      if (mountedRef.current) {
        setPhase((prev) =>
          prev.status === "editing" ? { ...prev, busy: "idle" } : prev
        );
      }
    }
  }, [api, fields.url, handleAuthFailure, onToast, phase]);

  const uploadMedia = useCallback(
    async (kind: "image" | "favicon") => {
      if (!api || phase.status !== "editing" || phase.busy !== "idle") return;

      const trimmedSlug = fields.slug.trim();
      if (trimmedSlug) {
        if (!isValidSlugFormat(trimmedSlug) || isReservedSlug(trimmedSlug)) {
          setPhase({
            status: "editing",
            busy: "idle",
            error: {
              kind: "slug",
              message:
                "Fix the slug format before uploading media (letters, numbers, and hyphens).",
            },
          });
          return;
        }
      }

      const busyTask: EditorBusyTask =
        kind === "favicon" ? "uploadFavicon" : "uploadImage";
      setPhase({ status: "editing", busy: busyTask, error: null });

      try {
        const result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ["images"],
          allowsEditing: true,
          aspect: kind === "favicon" ? [1, 1] : [16, 9],
          quality: kind === "favicon" ? 0.75 : 0.85,
          // Ask iOS PhotoKit to transcode HEIC/HEIF into compatible JPEG automatically.
          preferredAssetRepresentationMode:
            ImagePicker.UIImagePickerPreferredAssetRepresentationMode
              .Compatible,
        });

        if (!mountedRef.current || result.canceled || !result.assets?.[0]) {
          return;
        }
        const asset = result.assets[0];
        const mimeType = (asset.mimeType ?? "image/jpeg").toLowerCase();

        if (!UPLOAD_MIME_ALLOWLIST[kind].has(mimeType)) {
          onToast(
            kind === "favicon"
              ? "Unsupported favicon format. Choose PNG, JPEG, WebP, or ICO."
              : "Unsupported image format (HEIC/SVG not supported). Choose JPEG, PNG, WebP, or GIF.",
            "error"
          );
          return;
        }

        const maxBytes = UPLOAD_MAX_BYTES[kind];
        if (asset.fileSize && asset.fileSize > maxBytes) {
          const limitMb = Math.round(maxBytes / (1024 * 1024));
          onToast(`Image exceeds the ${limitMb} MB upload limit.`, "error");
          return;
        }

        // Server upload requires a non-empty slug; auto-fill one when creating.
        let slugForUpload = trimmedSlug;
        if (!slugForUpload) {
          slugForUpload = generateRandomSlug(
            instanceConfig?.slugDefaultLength ?? 6
          );
          patchFields({ slug: slugForUpload });
        }

        const ext =
          mimeType === "image/x-icon" || mimeType === "image/vnd.microsoft.icon"
            ? "ico"
            : (mimeType.split("/")[1] ?? "jpg");
        const uploaded = await api.uploadImage({
          uri: asset.uri,
          fileName: asset.fileName ?? `${kind}-${Date.now()}.${ext}`,
          mimeType,
          slug: slugForUpload,
          kind,
        });
        if (!mountedRef.current) return;

        patchFields(
          kind === "favicon"
            ? { favicon: uploaded.url }
            : { image: uploaded.url }
        );
        Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success
        ).catch(() => {});
        onToast(kind === "favicon" ? "Favicon uploaded" : "OG image uploaded");
      } catch (err) {
        if (!mountedRef.current) return;
        if (err instanceof APIError && err.code === "unauthorized") {
          handleAuthFailure();
        } else {
          const msg =
            err instanceof APIError
              ? err.inAppMessage
              : "Image upload requires storage configured on your instance.";
          onToast(msg, "error");
        }
      } finally {
        if (mountedRef.current) {
          setPhase((prev) =>
            prev.status === "editing" ? { ...prev, busy: "idle" } : prev
          );
        }
      }
    },
    [
      api,
      fields.slug,
      handleAuthFailure,
      instanceConfig,
      onToast,
      patchFields,
      phase,
    ]
  );

  const save = useCallback(async () => {
    if (!api || phase.status !== "editing" || phase.busy !== "idle") return;
    if (isEditing && !existing) {
      setPhase({
        status: "editing",
        busy: "idle",
        error: {
          kind: "form",
          message: "Link details could not be loaded. Close and try again.",
        },
      });
      return;
    }

    let workingFields = fields;
    if (tagDraft.trim()) {
      const tokens = tagDraft
        .split(/[,\s]+/)
        .map((t) => t.trim())
        .filter(Boolean);
      let nextTags = [...fields.tags];
      for (const token of tokens) {
        const res = validateNewTag(token, nextTags);
        if (!res.ok) {
          setPhase({
            status: "editing",
            busy: "idle",
            error: { kind: "tag", message: res.error },
          });
          return;
        }
        if (res.tag) nextTags = [...nextTags, res.tag];
      }
      workingFields = { ...fields, tags: nextTags };
      setFields(workingFields);
      setTagDraft("");
    }

    const validationError = validateEditorFields(workingFields, {
      existing,
      maxUrlLength: instanceConfig?.maxUrlLength,
    });
    if (validationError) {
      setPhase({
        status: "editing",
        busy: "idle",
        error: validationError,
      });
      return;
    }

    setPhase({ status: "editing", busy: "saving", error: null });
    try {
      const payload = buildLinkPayload(workingFields, existing, globalDefaults);
      const saved = isEditing
        ? await api.editLink(payload)
        : await api.createLink(payload);

      if (!mountedRef.current) return;
      upsertLocal(saved, { insertIntoList: true });

      if (isEditing) {
        onToast("Link updated");
        onEdited();
        return;
      }

      await copyAppText(
        buildShortURL(serverURL, saved.slug, saved.domain)
      );
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => {}
      );
      setPhase({ status: "created", link: saved });
    } catch (err) {
      if (!mountedRef.current) return;
      if (err instanceof APIError) {
        if (err.code === "slugTaken") {
          setPhase({
            status: "editing",
            busy: "idle",
            error: {
              kind: "slug",
              message: "Slug already taken. Try another or tap Random.",
            },
          });
          return;
        }
        if (err.code === "unauthorized") {
          setPhase({ status: "editing", busy: "idle", error: null });
          handleAuthFailure();
          return;
        }
        setPhase({
          status: "editing",
          busy: "idle",
          error: { kind: "form", message: err.inAppMessage },
        });
        return;
      }
      setPhase({
        status: "editing",
        busy: "idle",
        error: {
          kind: "form",
          message: err instanceof Error ? err.message : "Failed to save link.",
        },
      });
    }
  }, [
    api,
    existing,
    fields,
    globalDefaults,
    handleAuthFailure,
    instanceConfig?.maxUrlLength,
    isEditing,
    onEdited,
    onToast,
    phase,
    serverURL,
    tagDraft,
    upsertLocal,
  ]);

  return {
    isEditing,
    existing,
    loadingExisting,
    loadFailed,
    fields,
    tagDraft,
    setTagDraft,
    duplicateLink,
    phase,
    dirty,
    patchFields,
    clearErrorKind,
    addTag: addTagsBatch,
    removeTag,
    randomizeSlug,
    suggestAiSlug,
    suggestAiOg,
    uploadMedia,
    resetForNew,
    save,
  };
}
