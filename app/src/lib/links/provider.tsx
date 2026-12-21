import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { isSyntheticSearchId } from "../api/parsers";
import {
  APIError,
  isAbortError,
  type LinkCounters,
  type LinkSortOrder,
  type LinkStatusFilter,
  type SinkLink,
  type TagSummary,
} from "../api/types";
import { copyAppText } from "../clipboard";
import { buildShortURL, extractHost } from "../formatters";
import { t } from "../i18n";
import { useSession } from "../session/provider";

export type FilterLoadPhase =
  | "idle"
  | "loading"
  | "ready"
  | "storageNotReady";

export type FilterActivity = "idle" | "refreshing" | "loadingMore";

export interface FilterPageState {
  phase: FilterLoadPhase;
  activity: FilterActivity;
  links: SinkLink[];
  cursor?: string;
  listComplete: boolean;
  error: string | null;
}

const EMPTY_PAGE: FilterPageState = {
  phase: "idle",
  activity: "idle",
  links: [],
  listComplete: false,
  error: null,
};

const ALL_FILTERS: readonly LinkStatusFilter[] = ["active", "expired", "all"];

function createEmptyPages(): Record<LinkStatusFilter, FilterPageState> {
  return {
    active: { ...EMPTY_PAGE },
    expired: { ...EMPTY_PAGE },
    all: { ...EMPTY_PAGE },
  };
}

export interface LinksQueryScope {
  sort: LinkSortOrder;
  tag?: string;
  domain?: string;
}

export interface DeleteLinkResult {
  ok: boolean;
  unauthorized?: boolean;
  message?: string;
}

interface LinksStoreValue {
  pages: Record<LinkStatusFilter, FilterPageState>;
  counters: Record<string, LinkCounters>;
  tags: TagSummary[];
  /** Accumulated custom domains from instance config + discovered links. */
  knownDomains: string[];
  /** Increments on link edit/delete so active search results stay synchronized. */
  mutationVersion: number;
  scope: LinksQueryScope;
  setSort: (sort: LinkSortOrder) => void;
  setTagFilter: (tag?: string) => void;
  setDomainFilter: (domain?: string) => void;
  refresh: (filter: LinkStatusFilter) => Promise<void>;
  ensureLoaded: (filter: LinkStatusFilter) => Promise<void>;
  loadMore: (filter: LinkStatusFilter) => Promise<void>;
  refreshTags: () => Promise<void>;
  searchRemote: (params: {
    query: string;
    status: LinkStatusFilter;
    signal?: AbortSignal;
  }) => Promise<SinkLink[]>;
  deleteLink: (
    link: SinkLink,
    options?: { deleteAssets?: boolean }
  ) => Promise<DeleteLinkResult>;
  quickCreateLink: (url: string) => Promise<SinkLink>;
  upsertLocal: (
    link: SinkLink,
    options?: { insertIntoList?: boolean }
  ) => void;
  findLinkById: (id: string) => SinkLink | undefined;
  findLinkBySlug: (slug: string) => SinkLink | undefined;
  fetchLinkBySlug: (
    slug: string,
    signal?: AbortSignal
  ) => Promise<SinkLink | null>;
}

const LinksStoreContext = createContext<LinksStoreValue | null>(null);

export function LinksStoreProvider({ children }: { children: ReactNode }) {
  const { api, serverURL, instanceConfig, handleAuthFailure } = useSession();
  const [pages, setPages] = useState(createEmptyPages);
  const [counters, setCounters] = useState<Record<string, LinkCounters>>({});
  const [tags, setTags] = useState<TagSummary[]>([]);
  const [discoveredDomains, setDiscoveredDomains] = useState<string[]>([]);
  const [detailCache, setDetailCache] = useState<Record<string, SinkLink>>({});
  const [mutationVersion, setMutationVersion] = useState(0);
  const [scope, setScope] = useState<LinksQueryScope>({ sort: "newest" });

  const pagesRef = useRef(pages);
  pagesRef.current = pages;
  const countersRef = useRef(counters);
  countersRef.current = counters;
  const detailCacheRef = useRef(detailCache);
  detailCacheRef.current = detailCache;
  const scopeRef = useRef(scope);
  scopeRef.current = scope;

  // Monotonically increasing epoch per instance prevents stale responses from
  // a previous instance from overwriting a newly selected instance.
  const instanceEpochRef = useRef(0);
  const genRef = useRef<Record<LinkStatusFilter, number>>({
    active: 0,
    expired: 0,
    all: 0,
  });

  const recordDomainsFromLinks = useCallback((links: readonly SinkLink[]) => {
    const incoming: string[] = [];
    for (const link of links) {
      const d = link.domain?.trim().toLowerCase();
      if (d) incoming.push(d);
    }
    if (incoming.length === 0) return;
    setDiscoveredDomains((prev) => {
      const set = new Set(prev);
      let changed = false;
      for (const d of incoming) {
        if (!set.has(d)) {
          set.add(d);
          changed = true;
        }
      }
      return changed ? Array.from(set).sort() : prev;
    });
  }, []);

  useEffect(() => {
    instanceEpochRef.current += 1;
    genRef.current = {
      active: genRef.current.active + 1,
      expired: genRef.current.expired + 1,
      all: genRef.current.all + 1,
    };
    setPages(createEmptyPages());
    setCounters({});
    setTags([]);
    setDiscoveredDomains([]);
    setDetailCache({});
    setScope({ sort: "newest" });
    setMutationVersion((v) => v + 1);
  }, [api]);

  const fetchCounters = useCallback(
    async (ids: string[], onlyMissing = false) => {
      if (!api || ids.length === 0) return;
      const epoch = instanceEpochRef.current;
      const targets = onlyMissing
        ? ids.filter((id) => !countersRef.current[id])
        : ids;
      if (targets.length === 0) return;
      try {
        const rows = await api.counters({ ids: targets });
        if (instanceEpochRef.current !== epoch) return;
        setCounters((prev) => {
          const next = { ...prev };
          for (const row of rows) {
            if (row.id) {
              next[row.id] = {
                visits: row.visits,
                visitors: row.visitors,
                referers: row.referers,
              };
            }
          }
          return next;
        });
      } catch (err) {
        if (
          instanceEpochRef.current === epoch &&
          err instanceof APIError &&
          err.code === "unauthorized"
        ) {
          handleAuthFailure();
        }
      }
    },
    [api, handleAuthFailure]
  );

  const mapError = useCallback(
    (err: unknown): {
      message: string | null;
      storageNotReady: boolean;
      unauthorized: boolean;
    } => {
      if (err instanceof APIError) {
        if (err.code === "unauthorized") {
          handleAuthFailure();
          return { message: null, storageNotReady: false, unauthorized: true };
        }
        return {
          message: err.inAppMessage,
          storageNotReady: err.code === "storageNotReady",
          unauthorized: false,
        };
      }
      return {
        message: err instanceof Error ? err.message : t("common.something_wrong"),
        storageNotReady: false,
        unauthorized: false,
      };
    },
    [handleAuthFailure]
  );

  const refreshTags = useCallback(async () => {
    if (!api) return;
    const epoch = instanceEpochRef.current;
    try {
      const result = await api.listTags();
      if (instanceEpochRef.current !== epoch) return;
      setTags(result);
    } catch (err) {
      if (
        instanceEpochRef.current === epoch &&
        err instanceof APIError &&
        err.code === "unauthorized"
      ) {
        handleAuthFailure();
      }
    }
  }, [api, handleAuthFailure]);

  useEffect(() => {
    if (api) refreshTags();
  }, [api, refreshTags]);

  const resetPagesForScopeChange = useCallback(() => {
    genRef.current = {
      active: genRef.current.active + 1,
      expired: genRef.current.expired + 1,
      all: genRef.current.all + 1,
    };
    setPages(createEmptyPages());
  }, []);

  const setSort = useCallback(
    (sort: LinkSortOrder) => {
      if (scopeRef.current.sort === sort) return;
      setScope((prev) => ({ ...prev, sort }));
      resetPagesForScopeChange();
    },
    [resetPagesForScopeChange]
  );

  const setTagFilter = useCallback(
    (tag?: string) => {
      if (scopeRef.current.tag === tag) return;
      setScope((prev) => ({ ...prev, tag }));
      resetPagesForScopeChange();
    },
    [resetPagesForScopeChange]
  );

  const setDomainFilter = useCallback(
    (domain?: string) => {
      if (scopeRef.current.domain === domain) return;
      setScope((prev) => ({ ...prev, domain }));
      resetPagesForScopeChange();
    },
    [resetPagesForScopeChange]
  );

  const refresh = useCallback(
    async (filter: LinkStatusFilter) => {
      if (!api) return;
      const epoch = instanceEpochRef.current;
      const generation = ++genRef.current[filter];
      const activeScope = scopeRef.current;

      setPages((prev) => {
        const current = prev[filter];
        return {
          ...prev,
          [filter]: {
            ...current,
            phase: current.phase === "ready" ? "ready" : "loading",
            activity: current.phase === "ready" ? "refreshing" : "idle",
            error: null,
          },
        };
      });

      try {
        const res = await api.listLinks({
          limit: 100,
          status: filter,
          sort: activeScope.sort,
          tag: activeScope.tag,
          domain: activeScope.domain,
        });
        if (
          instanceEpochRef.current !== epoch ||
          genRef.current[filter] !== generation
        ) {
          return;
        }
        recordDomainsFromLinks(res.links);
        setPages((prev) => ({
          ...prev,
          [filter]: {
            phase: "ready",
            activity: "idle",
            links: res.links,
            cursor: res.cursor,
            listComplete: res.listComplete,
            error: null,
          },
        }));
        await fetchCounters(res.links.map((l) => l.id));
      } catch (err) {
        if (
          isAbortError(err) ||
          instanceEpochRef.current !== epoch ||
          genRef.current[filter] !== generation
        ) {
          return;
        }
        const { message, storageNotReady } = mapError(err);
        setPages((prev) => {
          const current = prev[filter];
          return {
            ...prev,
            [filter]: {
              ...current,
              phase: storageNotReady
                ? "storageNotReady"
                : current.phase === "loading"
                  ? "idle"
                  : current.phase,
              activity: "idle",
              error: message,
            },
          };
        });
      }
    },
    [api, fetchCounters, mapError, recordDomainsFromLinks]
  );

  const ensureLoaded = useCallback(
    async (filter: LinkStatusFilter) => {
      const current = pagesRef.current[filter];
      if (current.phase === "ready") {
        await fetchCounters(
          current.links.map((l) => l.id),
          true
        );
        return;
      }
      if (current.phase === "loading") return;
      await refresh(filter);
    },
    [fetchCounters, refresh]
  );

  const loadMore = useCallback(
    async (filter: LinkStatusFilter) => {
      if (!api) return;
      const current = pagesRef.current[filter];
      if (
        current.phase !== "ready" ||
        current.listComplete ||
        current.activity !== "idle" ||
        !current.cursor
      ) {
        return;
      }
      const epoch = instanceEpochRef.current;
      const generation = genRef.current[filter];
      const activeScope = scopeRef.current;

      setPages((prev) => ({
        ...prev,
        [filter]: { ...prev[filter], activity: "loadingMore" },
      }));

      try {
        const res = await api.listLinks({
          limit: 100,
          cursor: current.cursor,
          status: filter,
          sort: activeScope.sort,
          tag: activeScope.tag,
          domain: activeScope.domain,
        });
        if (
          instanceEpochRef.current !== epoch ||
          genRef.current[filter] !== generation
        ) {
          return;
        }
        recordDomainsFromLinks(res.links);
        setPages((prev) => {
          const existingIds = new Set(prev[filter].links.map((l) => l.id));
          const appended = res.links.filter((l) => !existingIds.has(l.id));
          return {
            ...prev,
            [filter]: {
              ...prev[filter],
              links: [...prev[filter].links, ...appended],
              cursor: res.cursor,
              listComplete: res.listComplete,
              activity: "idle",
            },
          };
        });
        await fetchCounters(res.links.map((l) => l.id), true);
      } catch (err) {
        if (
          isAbortError(err) ||
          instanceEpochRef.current !== epoch ||
          genRef.current[filter] !== generation
        ) {
          return;
        }
        const { message } = mapError(err);
        setPages((prev) => ({
          ...prev,
          [filter]: {
            ...prev[filter],
            activity: "idle",
            error: message,
          },
        }));
      }
    },
    [api, fetchCounters, mapError, recordDomainsFromLinks]
  );

  const searchRemote = useCallback(
    async ({
      query,
      status,
      signal,
    }: {
      query: string;
      status: LinkStatusFilter;
      signal?: AbortSignal;
    }): Promise<SinkLink[]> => {
      if (!api || !query.trim()) return [];
      const epoch = instanceEpochRef.current;
      const activeScope = scopeRef.current;
      const results = await api.searchLinks({
        q: query.trim(),
        status,
        tag: activeScope.tag,
        domain: activeScope.domain,
        limit: 50,
        signal,
      });

      if (instanceEpochRef.current !== epoch) return [];
      recordDomainsFromLinks(results);

      // Hydrate search items from local pages / detail cache whenever available so rows
      // keep their real `id`, timestamps, password/expiration badges, and counters.
      const hydrated = results.map((item) => {
        const cleanSlug = item.slug.trim().toLowerCase();
        const detailCached = detailCacheRef.current[cleanSlug];
        if (detailCached) return detailCached;
        for (const f of ALL_FILTERS) {
          const cached = pagesRef.current[f].links.find(
            (l) => l.slug.toLowerCase() === cleanSlug
          );
          if (cached) return cached;
        }
        return item;
      });

      const realIds = hydrated
        .map((l) => l.id)
        .filter((id) => !isSyntheticSearchId(id));
      if (realIds.length > 0) {
        fetchCounters(realIds, true).catch(() => {});
      }
      return hydrated;
    },
    [api, fetchCounters, recordDomainsFromLinks]
  );

  const deleteLink = useCallback(
    async (
      link: SinkLink,
      options?: { deleteAssets?: boolean }
    ): Promise<DeleteLinkResult> => {
      if (!api) return { ok: false, unauthorized: true };
      const epoch = instanceEpochRef.current;
      const slugKey = link.slug.trim().toLowerCase();
      try {
        await api.deleteLink(link.slug, options);
        if (instanceEpochRef.current !== epoch) return { ok: true };

        // Match by both id and slug so synthetic search items (`slug:...`) also evict
        // any cached full link with the same slug.
        setPages((prev) => {
          const next = { ...prev };
          for (const f of ALL_FILTERS) {
            next[f] = {
              ...prev[f],
              links: prev[f].links.filter(
                (item) =>
                  item.id !== link.id &&
                  item.slug.trim().toLowerCase() !== slugKey
              ),
            };
          }
          return next;
        });
        setDetailCache((prev) => {
          if (!(slugKey in prev)) return prev;
          const next = { ...prev };
          delete next[slugKey];
          return next;
        });
        setCounters((prev) => {
          if (!(link.id in prev)) return prev;
          const next = { ...prev };
          delete next[link.id];
          return next;
        });
        setMutationVersion((v) => v + 1);
        refreshTags().catch(() => {});
        return { ok: true };
      } catch (err) {
        const mapped = mapError(err);
        return {
          ok: false,
          unauthorized: mapped.unauthorized,
          message: mapped.message ?? undefined,
        };
      }
    },
    [api, mapError, refreshTags]
  );

  const upsertLocal = useCallback(
    (link: SinkLink, options?: { insertIntoList?: boolean }) => {
      const insertIntoList = options?.insertIntoList ?? true;
      const slugKey = link.slug.trim().toLowerCase();
      recordDomainsFromLinks([link]);

      setDetailCache((prev) => ({ ...prev, [slugKey]: link }));

      const nowSec = Math.floor(Date.now() / 1000);
      const isExpired = Boolean(
        link.expiration && link.expiration > 0 && link.expiration <= nowSec
      );
      const activeScope = scopeRef.current;
      const matchesScope =
        (!activeScope.tag || (link.tags?.includes(activeScope.tag) ?? false)) &&
        (!activeScope.domain || link.domain === activeScope.domain);

      setPages((prev) => {
        const next = { ...prev };
        for (const f of ALL_FILTERS) {
          const page = prev[f];
          if (page.phase !== "ready") continue;
          const idx = page.links.findIndex(
            (item) =>
              item.id === link.id || item.slug.trim().toLowerCase() === slugKey
          );
          const belongs =
            matchesScope &&
            (f === "all" || (f === "expired" ? isExpired : !isExpired));

          if (idx >= 0 && belongs) {
            const updated = [...page.links];
            updated[idx] = link;
            next[f] = { ...page, links: updated };
          } else if (idx >= 0 && !belongs) {
            next[f] = {
              ...page,
              links: page.links.filter(
                (item) =>
                  item.id !== link.id &&
                  item.slug.trim().toLowerCase() !== slugKey
              ),
            };
          } else if (idx < 0 && belongs && insertIntoList) {
            // Respect current sort order for newly created links when possible.
            const nextList =
              activeScope.sort === "oldest"
                ? [...page.links, link]
                : [link, ...page.links];
            next[f] = { ...page, links: nextList };
          }
        }
        return next;
      });
      if (insertIntoList) {
        setMutationVersion((v) => v + 1);
        refreshTags().catch(() => {});
      }
    },
    [recordDomainsFromLinks, refreshTags]
  );

  const quickCreateLink = useCallback(
    async (url: string): Promise<SinkLink> => {
      if (!api) throw new APIError("unauthorized");
      const created = await api.createLink({ url: url.trim() });
      upsertLocal(created, { insertIntoList: true });
      await copyAppText(
        buildShortURL(serverURL, created.slug, created.domain)
      );
      return created;
    },
    [api, serverURL, upsertLocal]
  );

  const findLinkById = useCallback((id: string): SinkLink | undefined => {
    for (const f of ALL_FILTERS) {
      const found = pagesRef.current[f].links.find((l) => l.id === id);
      if (found) return found;
    }
    for (const cached of Object.values(detailCacheRef.current)) {
      if (cached.id === id) return cached;
    }
    return undefined;
  }, []);

  const findLinkBySlug = useCallback((slug: string): SinkLink | undefined => {
    const clean = slug.trim().toLowerCase();
    for (const f of ALL_FILTERS) {
      const found = pagesRef.current[f].links.find(
        (l) => l.slug.toLowerCase() === clean
      );
      if (found) return found;
    }
    return detailCacheRef.current[clean];
  }, []);

  const fetchLinkBySlug = useCallback(
    async (slug: string, signal?: AbortSignal): Promise<SinkLink | null> => {
      const cached = findLinkBySlug(slug);
      if (cached) return cached;
      if (!api) return null;
      const epoch = instanceEpochRef.current;
      try {
        const fetched = await api.queryLink(slug, signal);
        if (instanceEpochRef.current !== epoch) return null;
        // Cache for detail/search lookup without inserting an old link at row 0 of the list.
        upsertLocal(fetched, { insertIntoList: false });
        fetchCounters([fetched.id], true).catch(() => {});
        return fetched;
      } catch (err) {
        if (isAbortError(err)) return null;
        if (
          instanceEpochRef.current === epoch &&
          err instanceof APIError &&
          err.code === "unauthorized"
        ) {
          handleAuthFailure();
        }
        return null;
      }
    },
    [api, fetchCounters, findLinkBySlug, handleAuthFailure, upsertLocal]
  );

  const prevKnownDomainsRef = useRef<string[]>([]);
  const knownDomains = useMemo(() => {
    const set = new Set<string>(discoveredDomains);
    if (instanceConfig?.domains) {
      for (const dom of instanceConfig.domains) {
        if (dom.trim()) set.add(dom.trim().toLowerCase());
      }
    }
    const baseHost = serverURL ? extractHost(serverURL).toLowerCase() : "";
    if (baseHost && set.size > 0) {
      set.add(baseHost);
    }
    const next = Array.from(set).sort();
    const prev = prevKnownDomainsRef.current;
    if (
      prev.length === next.length &&
      prev.every((value, index) => value === next[index])
    ) {
      return prev;
    }
    prevKnownDomainsRef.current = next;
    return next;
  }, [discoveredDomains, instanceConfig, serverURL]);

  const value = useMemo<LinksStoreValue>(
    () => ({
      pages,
      counters,
      tags,
      knownDomains,
      mutationVersion,
      scope,
      setSort,
      setTagFilter,
      setDomainFilter,
      refresh,
      ensureLoaded,
      loadMore,
      refreshTags,
      searchRemote,
      deleteLink,
      quickCreateLink,
      upsertLocal,
      findLinkById,
      findLinkBySlug,
      fetchLinkBySlug,
    }),
    [
      pages,
      counters,
      tags,
      knownDomains,
      mutationVersion,
      scope,
      setSort,
      setTagFilter,
      setDomainFilter,
      refresh,
      ensureLoaded,
      loadMore,
      refreshTags,
      searchRemote,
      deleteLink,
      quickCreateLink,
      upsertLocal,
      findLinkById,
      findLinkBySlug,
      fetchLinkBySlug,
    ]
  );

  return (
    <LinksStoreContext.Provider value={value}>
      {children}
    </LinksStoreContext.Provider>
  );
}

export function useLinksStore(): LinksStoreValue {
  const ctx = useContext(LinksStoreContext);
  if (!ctx) {
    throw new Error("useLinksStore must be used inside <LinksStoreProvider>");
  }
  return ctx;
}
