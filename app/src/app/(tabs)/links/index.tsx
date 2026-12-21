import { router, Stack } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import {
  ArrowUpDown,
  Check,
  Clock,
  Globe,
  Hash,
  Link2,
  Plus,
  Search,
  Server,
  SlidersHorizontal,
  WifiOff,
} from "lucide-react-native";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  type NativeSyntheticEvent,
  Platform,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { ClipboardBanner } from "@/components/links/clipboard-banner";
import {
  LinkActionsSheet,
  type LinkSheetAction,
} from "@/components/links/link-actions-sheet";
import { LinkDetailContent } from "@/components/links/link-detail-content";
import { LinkRow } from "@/components/links/link-row";
import { InstanceSwitcherSheet } from "@/components/session/instance-switcher-sheet";
import {
  ActionRow,
  BottomSheet,
  EmptyState,
  ErrorBanner,
  FilterPill,
  GroupedListRow,
  Hairline,
  IconButton,
  LinkDetailSkeleton,
  LinksListSkeleton,
  SearchInput,
  SlidingSegmentedControl,
  useToast,
  type SegmentOption,
} from "@/components/ui";
import { isSyntheticSearchId } from "@/lib/api/parsers";
import {
  isAbortError,
  type LinkSortOrder,
  type LinkStatusFilter,
  type SavedInstance,
  type SinkLink,
  type TagSummary,
} from "@/lib/api/types";
import {
  buildShortURL,
  displayShortURL,
  extractHost,
  filterLinksByQuery,
} from "@/lib/formatters";
import { confirmDeleteLink } from "@/lib/links/actions";
import { copyAppText } from "@/lib/clipboard";
import { useLinksStore } from "@/lib/links/provider";
import { useClipboardUrl } from "@/lib/links/use-clipboard-url";
import { useSession } from "@/lib/session/provider";
import { useAdaptiveLayout } from "@/lib/theme/layout";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_SPACING } from "@/lib/theme/tokens";

const FILTER_OPTIONS: readonly SegmentOption<LinkStatusFilter>[] = [
  { value: "active", label: "Active" },
  { value: "expired", label: "Expired" },
  { value: "all", label: "All" },
];

const SORT_OPTIONS: readonly { value: LinkSortOrder; label: string }[] = [
  { value: "newest", label: "Newest First" },
  { value: "oldest", label: "Oldest First" },
  { value: "az", label: "Slug A → Z" },
  { value: "za", label: "Slug Z → A" },
];

interface LinksIosHeaderProps {
  searchPlaceholder: string;
  onSearchCancel: () => void;
  onSearchChange: (e: NativeSyntheticEvent<{ text: string }>) => void;
  instances: readonly SavedInstance[];
  activeInstanceId?: string;
  onSwitchInstance: (id: string) => void;
  onAddInstance: () => void;
  onCreateLink: () => void;
  hasUserFilters: boolean;
  sort: LinkSortOrder;
  tag?: string;
  domain?: string;
  tags: readonly TagSummary[];
  knownDomains: readonly string[];
  showMultipleDomains: boolean;
  onSelectSort: (sort: LinkSortOrder) => void;
  onSelectTag: (tag?: string) => void;
  onSelectDomain: (domain?: string) => void;
}

/**
 * Isolated & memoized iOS navigation header config.
 * Keeps `Stack.Title`, `Stack.SearchBar`, and `Stack.Toolbar` from re-registering
 * native navigation items mid-scroll when pagination or async counters re-render
 * the list screen.
 */
const LinksIosHeader = memo(function LinksIosHeader({
  searchPlaceholder,
  onSearchCancel,
  onSearchChange,
  instances,
  activeInstanceId,
  onSwitchInstance,
  onAddInstance,
  onCreateLink,
  hasUserFilters,
  sort,
  tag,
  domain,
  tags,
  knownDomains,
  showMultipleDomains,
  onSelectSort,
  onSelectTag,
  onSelectDomain,
}: LinksIosHeaderProps) {
  return (
    <>
      <Stack.Title large>Links</Stack.Title>

      <Stack.SearchBar
        autoCapitalize="none"
        hideWhenScrolling={false}
        obscureBackground={false}
        onCancelButtonPress={onSearchCancel}
        onChangeText={onSearchChange}
        placeholder={searchPlaceholder}
      />

      {instances.length > 1 ? (
        <Stack.Toolbar placement="left">
          <Stack.Toolbar.Menu icon="server.rack" title="Instances">
            {instances.map((inst) => (
              <Stack.Toolbar.MenuAction
                isOn={inst.id === activeInstanceId}
                key={inst.id}
                onPress={() => {
                  if (inst.id !== activeInstanceId) {
                    onSwitchInstance(inst.id);
                  }
                }}
              >
                {inst.serverDisplay}
              </Stack.Toolbar.MenuAction>
            ))}
            <Stack.Toolbar.MenuAction icon="plus" onPress={onAddInstance}>
              Add Instance
            </Stack.Toolbar.MenuAction>
          </Stack.Toolbar.Menu>
        </Stack.Toolbar>
      ) : null}

      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Menu
          icon={
            hasUserFilters
              ? "line.3.horizontal.decrease.circle.fill"
              : "line.3.horizontal.decrease.circle"
          }
          title="Sort & Filter"
        >
          <Stack.Toolbar.Menu inline title="Sort">
            {SORT_OPTIONS.map((opt) => (
              <Stack.Toolbar.MenuAction
                isOn={sort === opt.value}
                key={opt.value}
                onPress={() => onSelectSort(opt.value)}
              >
                {opt.label}
              </Stack.Toolbar.MenuAction>
            ))}
          </Stack.Toolbar.Menu>

          {tags.length > 0 ? (
            <Stack.Toolbar.Menu icon="number" title="Filter by Tag">
              <Stack.Toolbar.MenuAction
                isOn={!tag}
                onPress={() => onSelectTag(undefined)}
              >
                All Tags
              </Stack.Toolbar.MenuAction>
              {tags.slice(0, 15).map((t) => (
                <Stack.Toolbar.MenuAction
                  isOn={tag === t.name}
                  key={t.name}
                  onPress={() => onSelectTag(tag === t.name ? undefined : t.name)}
                >
                  {`#${t.name} (${t.count})`}
                </Stack.Toolbar.MenuAction>
              ))}
            </Stack.Toolbar.Menu>
          ) : null}

          {showMultipleDomains ? (
            <Stack.Toolbar.Menu icon="globe" title="Filter by Domain">
              <Stack.Toolbar.MenuAction
                isOn={!domain}
                onPress={() => onSelectDomain(undefined)}
              >
                All Domains
              </Stack.Toolbar.MenuAction>
              {knownDomains.map((dom) => (
                <Stack.Toolbar.MenuAction
                  isOn={domain === dom}
                  key={dom}
                  onPress={() => onSelectDomain(domain === dom ? undefined : dom)}
                >
                  {dom}
                </Stack.Toolbar.MenuAction>
              ))}
            </Stack.Toolbar.Menu>
          ) : null}
        </Stack.Toolbar.Menu>

        <Stack.Toolbar.Button
          accessibilityLabel="New link"
          icon="plus"
          onPress={onCreateLink}
          variant="prominent"
        >
          New Link
        </Stack.Toolbar.Button>
      </Stack.Toolbar>
    </>
  );
});

/**
 * Right-hand detail pane used on regular-width displays (iPhone Duo inner / iPad).
 * Hydrates synthetic search items via `queryLink` on demand and supports pull-to-refresh.
 */
const SplitDetailPane = memo(function SplitDetailPane({
  link,
  paddingRight,
  onCleared,
}: {
  link: SinkLink | null;
  paddingRight: number;
  onCleared: () => void;
}) {
  const { colors } = useAppTheme();
  const { api, handleAuthFailure } = useSession();
  const { findLinkBySlug, fetchLinkBySlug, upsertLocal } = useLinksStore();
  const [hydrated, setHydrated] = useState<SinkLink | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const cachedFull = link ? findLinkBySlug(link.slug) : undefined;
  const resolvedLink =
    cachedFull ??
    (hydrated && link && hydrated.slug === link.slug ? hydrated : link);
  const needsHydration = Boolean(
    link &&
      !cachedFull &&
      isSyntheticSearchId(link.id) &&
      hydrated?.slug !== link.slug
  );
  const [resolving, setResolving] = useState(needsHydration);

  useEffect(() => {
    setHydrated(null);
  }, [api]);

  useEffect(() => {
    if (!needsHydration || !link) {
      setResolving(false);
      return;
    }
    const controller = new AbortController();
    setResolving(true);
    fetchLinkBySlug(link.slug, controller.signal).then((found) => {
      if (controller.signal.aborted) return;
      if (found) setHydrated(found);
      setResolving(false);
    });
    return () => controller.abort();
  }, [fetchLinkBySlug, link, needsHydration]);

  const handleRefresh = useCallback(async () => {
    if (!resolvedLink) return;
    setRefreshing(true);
    setRefreshKey((k) => k + 1);
    try {
      if (api) {
        const fresh = await api.queryLink(resolvedLink.slug);
        upsertLocal(fresh, { insertIntoList: false });
        setHydrated(fresh);
      }
    } catch (err) {
      if (err instanceof Error && "code" in err && (err as { code?: string }).code === "unauthorized") {
        handleAuthFailure();
      }
    } finally {
      setRefreshing(false);
    }
  }, [api, handleAuthFailure, resolvedLink, upsertLocal]);

  return (
    <ScrollView
      contentContainerStyle={[
        styles.detailPaneContent,
        { paddingRight },
      ]}
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={
        resolvedLink ? (
          <RefreshControl
            onRefresh={handleRefresh}
            refreshing={refreshing}
            tintColor={colors.muted}
          />
        ) : undefined
      }
      showsVerticalScrollIndicator={false}
      style={[styles.detailPane, { backgroundColor: colors.bg }]}
    >
      {resolving ? (
        <LinkDetailSkeleton />
      ) : resolvedLink ? (
        <LinkDetailContent
          key={resolvedLink.slug}
          link={resolvedLink}
          onDeleted={onCleared}
          refreshKey={refreshKey}
          showInlineEditAction
        />
      ) : (
        <View style={styles.detailEmpty}>
          <EmptyState
            description="Select a short link on the left to inspect its clicks, preview, and redirects."
            icon={<Link2 color={colors.muted} size={22} strokeWidth={1.8} />}
            title="Select a Link"
          />
        </View>
      )}
    </ScrollView>
  );
});

export default function LinksScreen() {
  const { colors } = useAppTheme();
  const layout = useAdaptiveLayout();
  const {
    serverURL,
    serverDisplay,
    instances,
    activeInstance,
    switchInstance,
  } = useSession();
  const {
    pages,
    counters,
    tags,
    knownDomains,
    mutationVersion,
    scope,
    setSort,
    setTagFilter,
    setDomainFilter,
    ensureLoaded,
    refresh,
    loadMore,
    searchRemote,
    deleteLink,
    quickCreateLink,
  } = useLinksStore();
  const toast = useToast();

  const [filter, setFilter] = useState<LinkStatusFilter>("active");
  const [searchText, setSearchText] = useState("");
  const [searchRefreshNonce, setSearchRefreshNonce] = useState(0);
  const [remoteSearchState, setRemoteSearchState] = useState<{
    query: string;
    loading: boolean;
    results: SinkLink[] | null;
  }>({ query: "", loading: false, results: null });
  const [quickBusy, setQuickBusy] = useState(false);
  const [clipboardEditBusy, setClipboardEditBusy] = useState(false);
  const [actionLink, setActionLink] = useState<SinkLink | null>(null);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [instanceSheetOpen, setInstanceSheetOpen] = useState(false);

  // Reset transient screen state when switching instances.
  useEffect(() => {
    setSearchText("");
    setRemoteSearchState({ query: "", loading: false, results: null });
    setSelectedSlug(null);
    setActionLink(null);
  }, [activeInstance?.id]);

  const searchAbortRef = useRef<AbortController | null>(null);
  const openSwipeCloseRef = useRef<(() => void) | null>(null);
  const clipboardBlockedHosts = useMemo(() => {
    const hosts = [serverURL, serverDisplay, ...knownDomains];
    for (const inst of instances) {
      hosts.push(inst.serverURL, inst.serverDisplay);
    }
    return hosts;
  }, [instances, knownDomains, serverDisplay, serverURL]);
  const clipboard = useClipboardUrl(clipboardBlockedHosts);

  const closeOpenSwipe = useCallback(() => {
    openSwipeCloseRef.current?.();
    openSwipeCloseRef.current = null;
  }, []);

  const handleSwipeOpen = useCallback((closeFn: () => void) => {
    if (openSwipeCloseRef.current && openSwipeCloseRef.current !== closeFn) {
      openSwipeCloseRef.current();
    }
    openSwipeCloseRef.current = closeFn;
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      ensureLoaded(filter);
    }, 90);
    return () => clearTimeout(timer);
  }, [ensureLoaded, filter, scope]);

  // Debounced server-side search via GET /api/link/search so queries work past 100 links.
  const trimmedSearch = searchText.trim();
  useEffect(() => {
    searchAbortRef.current?.abort();
    if (!trimmedSearch) {
      setRemoteSearchState({ query: "", loading: false, results: null });
      return;
    }

    const controller = new AbortController();
    searchAbortRef.current = controller;
    setRemoteSearchState((prev) => ({
      query: trimmedSearch,
      loading: true,
      results: prev.query === trimmedSearch ? prev.results : null,
    }));

    const timer = setTimeout(async () => {
      try {
        const results = await searchRemote({
          query: trimmedSearch,
          status: filter,
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setRemoteSearchState({
            query: trimmedSearch,
            loading: false,
            results,
          });
        }
      } catch (err) {
        if (isAbortError(err)) return;
        if (!controller.signal.aborted) {
          setRemoteSearchState({
            query: trimmedSearch,
            loading: false,
            results: null,
          });
        }
      }
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    filter,
    mutationVersion,
    scope.domain,
    scope.tag,
    searchRefreshNonce,
    searchRemote,
    trimmedSearch,
  ]);

  const page = pages[filter];

  const displayedLinks = useMemo(() => {
    if (!trimmedSearch) return page.links;
    if (
      remoteSearchState.query === trimmedSearch &&
      remoteSearchState.results !== null
    ) {
      return remoteSearchState.results;
    }
    return filterLinksByQuery(page.links, trimmedSearch);
  }, [
    page.links,
    remoteSearchState.query,
    remoteSearchState.results,
    trimmedSearch,
  ]);

  const getShortURL = useCallback(
    (link: SinkLink) => buildShortURL(serverURL, link.slug, link.domain),
    [serverURL]
  );

  const copyLink = useCallback(
    async (link: SinkLink) => {
      await copyAppText(getShortURL(link));
      toast.show("Link copied");
    },
    [getShortURL, toast]
  );

  const shareLink = useCallback(
    async (link: SinkLink) => {
      const short = getShortURL(link);
      try {
        await Share.share({ message: short, url: short });
      } catch {
        // User dismissed share sheet.
      }
    },
    [getShortURL]
  );

  const triggerDelete = useCallback(
    (link: SinkLink) => {
      const slugKey = link.slug.trim().toLowerCase();
      confirmDeleteLink({
        link,
        serverDisplay,
        deleteLink,
        onSuccess: () => {
          setRemoteSearchState((prev) =>
            prev.results
              ? {
                  ...prev,
                  results: prev.results.filter(
                    (item) => item.slug.trim().toLowerCase() !== slugKey
                  ),
                }
              : prev
          );
          setSelectedSlug((prev) =>
            prev?.trim().toLowerCase() === slugKey ? null : prev
          );
          toast.show("Link deleted");
        },
        onError: (msg) => toast.show(msg || "Failed to delete link", "error"),
      });
    },
    [deleteLink, serverDisplay, toast]
  );

  const activeDetailLink = useMemo(() => {
    if (displayedLinks.length === 0) return null;
    if (selectedSlug) {
      const matched = displayedLinks.find((l) => l.slug === selectedSlug);
      if (matched) return matched;
    }
    return displayedLinks[0];
  }, [displayedLinks, selectedSlug]);

  const handleRowPress = useCallback(
    (link: SinkLink) => {
      closeOpenSwipe();
      setSelectedSlug(link.slug);
      if (layout.isRegularWidth) return;
      router.push({
        pathname: "/(tabs)/links/[id]",
        params: { id: link.id, slug: link.slug },
      });
    },
    [closeOpenSwipe, layout.isRegularWidth]
  );

  const handleRowLongPress = useCallback(
    (link: SinkLink) => {
      closeOpenSwipe();
      setActionLink(link);
    },
    [closeOpenSwipe]
  );

  const handleRowEdit = useCallback((link: SinkLink) => {
    router.push({
      pathname: "/link-editor",
      params: { id: link.id, slug: link.slug },
    });
  }, []);

  const handleSearchCancel = useCallback(() => {
    setSearchText("");
  }, []);

  const handleSearchChange = useCallback(
    (e: NativeSyntheticEvent<{ text: string }>) => {
      setSearchText(e.nativeEvent.text);
    },
    []
  );

  const handleCreateLink = useCallback(() => {
    router.push("/link-editor");
  }, []);

  const handleAddInstance = useCallback(() => {
    router.push("/add-instance");
  }, []);

  const handleSheetAction = useCallback(
    async (action: LinkSheetAction, link: SinkLink) => {
      const short = getShortURL(link);
      switch (action) {
        case "copy":
          await copyLink(link);
          break;
        case "share":
          await shareLink(link);
          break;
        case "open":
          await WebBrowser.openBrowserAsync(link.url);
          break;
        case "qr":
          router.push({
            pathname: "/qr-code",
            params: { shortURL: short, slug: link.slug },
          });
          break;
        case "edit":
          handleRowEdit(link);
          break;
        case "stats":
          router.navigate({
            pathname: "/(tabs)/analytics",
            params: { slug: link.slug },
          });
          break;
        case "delete":
          triggerDelete(link);
          break;
      }
    },
    [copyLink, getShortURL, handleRowEdit, shareLink, triggerDelete]
  );

  const handleClipboardEdit = async () => {
    if (clipboardEditBusy) return;
    setClipboardEditBusy(true);
    try {
      const res = await clipboard.consumeUrl();
      if (res.kind === "invalid") {
        toast.show("No valid URL in clipboard", "error");
      } else if (res.kind === "alreadyShort") {
        toast.show("Already a short link on this instance");
      } else {
        router.push({
          pathname: "/link-editor",
          params: { prefillUrl: res.url },
        });
      }
    } finally {
      setClipboardEditBusy(false);
    }
  };

  const handleClipboardQuickShorten = async () => {
    if (quickBusy) return;
    setQuickBusy(true);
    try {
      const res = await clipboard.consumeUrl();
      if (res.kind === "invalid") {
        toast.show("No valid URL in clipboard", "error");
        return;
      }
      if (res.kind === "alreadyShort") {
        toast.show("Already a short link on this instance");
        return;
      }
      const created = await quickCreateLink(res.url);
      const short = buildShortURL(serverURL, created.slug, created.domain);
      toast.show(`Copied ${displayShortURL(short)}`);
    } catch (err) {
      toast.show(
        err instanceof Error ? err.message : "Failed to shorten link",
        "error"
      );
    } finally {
      setQuickBusy(false);
    }
  };

  const baseHost = serverURL ? extractHost(serverURL).toLowerCase() : "";
  const showMultipleDomains =
    knownDomains.some((d) => d.toLowerCase() !== baseHost) ||
    knownDomains.length > 1;
  const hasUserFilters =
    scope.sort !== "newest" || Boolean(scope.tag) || Boolean(scope.domain);
  const activeSortLabel =
    SORT_OPTIONS.find((o) => o.value === scope.sort)?.label ?? "Newest";
  const searchPlaceholder = serverDisplay
    ? `Search ${serverDisplay}...`
    : "Search slugs, URLs, tags...";

  const renderEmpty = useCallback(() => {
    if (page.phase === "storageNotReady") return null;

    if (
      (page.phase === "loading" && !trimmedSearch) ||
      (trimmedSearch &&
        remoteSearchState.loading &&
        displayedLinks.length === 0)
    ) {
      return <LinksListSkeleton />;
    }

    if (page.error && page.links.length === 0 && !trimmedSearch) {
      return (
        <EmptyState
          actionLabel="Retry"
          description={page.error}
          icon={<WifiOff color={colors.muted} size={22} strokeWidth={1.8} />}
          onAction={() => refresh(filter)}
          title="Couldn't load links"
        />
      );
    }

    if (trimmedSearch.length > 0) {
      return (
        <EmptyState
          actionLabel="Clear search"
          description={`No links matching "${trimmedSearch}".`}
          icon={<Search color={colors.muted} size={22} strokeWidth={1.8} />}
          onAction={() => setSearchText("")}
          title="No results"
        />
      );
    }

    if (scope.tag || scope.domain) {
      return (
        <EmptyState
          actionLabel="Clear filters"
          description="No links match the selected tag or domain filter."
          icon={<Link2 color={colors.muted} size={22} strokeWidth={1.8} />}
          onAction={() => {
            setTagFilter(undefined);
            setDomainFilter(undefined);
          }}
          title="No matching links"
        />
      );
    }

    if (filter === "expired") {
      return (
        <EmptyState
          description="Links with a past expiration date appear here."
          icon={<Clock color={colors.muted} size={22} strokeWidth={1.8} />}
          title="No expired links"
        />
      );
    }

    return (
      <EmptyState
        actionLabel="Create Link"
        description="Shorten your first URL to start tracking clicks."
        icon={<Link2 color={colors.muted} size={22} strokeWidth={1.8} />}
        onAction={() => router.push("/link-editor")}
        title={filter === "active" ? "No active links" : "No links yet"}
      />
    );
  }, [
    colors.muted,
    displayedLinks.length,
    filter,
    page.error,
    page.links.length,
    page.phase,
    refresh,
    remoteSearchState.loading,
    scope.domain,
    scope.tag,
    setDomainFilter,
    setTagFilter,
    trimmedSearch,
  ]);

  // Memoize ListHeaderComponent so async counter arrivals never recreate header views.
  const listHeader = useMemo(
    () => (
      <View style={styles.listHeader}>
        {Platform.OS === "android" ? (
          <SearchInput
            onChangeText={setSearchText}
            placeholder={searchPlaceholder}
            value={searchText}
          />
        ) : null}

        <SlidingSegmentedControl
          onChange={(next) => {
            closeOpenSwipe();
            setFilter(next);
          }}
          options={FILTER_OPTIONS}
          value={filter}
        />

        {/* Only render active filter chips when explicitly chosen by the user (zero initial jitter). */}
        {hasUserFilters ? (
          <ScrollView
            contentContainerStyle={styles.chipsRow}
            horizontal
            showsHorizontalScrollIndicator={false}
          >
            {scope.sort !== "newest" ? (
              <FilterPill
                active
                icon={
                  <ArrowUpDown
                    color={colors.primaryFg}
                    size={12}
                    strokeWidth={2.2}
                  />
                }
                label={activeSortLabel}
                onPress={() => setSort("newest")}
                removable
              />
            ) : null}

            {scope.domain ? (
              <FilterPill
                active
                icon={
                  <Globe
                    color={colors.primaryFg}
                    size={12}
                    strokeWidth={2}
                  />
                }
                label={scope.domain}
                mono
                onPress={() => setDomainFilter(undefined)}
                removable
              />
            ) : null}

            {scope.tag ? (
              <FilterPill
                active
                label={`#${scope.tag}`}
                onPress={() => setTagFilter(undefined)}
                removable
              />
            ) : null}
          </ScrollView>
        ) : null}

        {page.error &&
        (page.links.length > 0 || page.phase === "storageNotReady") ? (
          <ErrorBanner message={page.error} onRetry={() => refresh(filter)} />
        ) : null}
      </View>
    ),
    [
      activeSortLabel,
      closeOpenSwipe,
      colors.primaryFg,
      filter,
      hasUserFilters,
      page.error,
      page.links.length,
      page.phase,
      refresh,
      scope.domain,
      scope.sort,
      scope.tag,
      searchPlaceholder,
      searchText,
      setDomainFilter,
      setSort,
      setTagFilter,
    ]
  );

  const renderItem = useCallback(
    ({ item, index }: { item: SinkLink; index: number }) => (
      <GroupedListRow
        hairlineInset={68}
        isFirst={index === 0}
        isLast={index === displayedLinks.length - 1}
      >
        <LinkRow
          counter={counters[item.id]}
          link={item}
          onDelete={triggerDelete}
          onEdit={handleRowEdit}
          onLongPress={handleRowLongPress}
          onPress={handleRowPress}
          onQuickCopy={copyLink}
          onSwipeOpen={handleSwipeOpen}
          selected={
            layout.isRegularWidth && activeDetailLink?.slug === item.slug
          }
          shortURL={getShortURL(item)}
          showDomainPrefix={showMultipleDomains}
        />
      </GroupedListRow>
    ),
    [
      activeDetailLink?.slug,
      copyLink,
      counters,
      displayedLinks.length,
      getShortURL,
      handleRowEdit,
      handleRowLongPress,
      handleRowPress,
      handleSwipeOpen,
      layout.isRegularWidth,
      showMultipleDomains,
      triggerDelete,
    ]
  );

  const linksFlatList = (
    <FlatList
      contentContainerStyle={[
        styles.listContent,
        {
          paddingLeft: layout.paddingLeft,
          paddingRight: layout.isRegularWidth ? 0 : layout.paddingRight,
        },
        clipboard.offer.status === "available" && styles.listContentWithFloat,
      ]}
      contentInsetAdjustmentBehavior="automatic"
      data={displayedLinks}
      initialNumToRender={12}
      keyboardDismissMode="on-drag"
      keyExtractor={(item) => item.id}
      ListEmptyComponent={renderEmpty}
      ListFooterComponent={
        page.activity === "loadingMore" && !trimmedSearch ? (
          <View style={styles.footerLoader}>
            <ActivityIndicator color={colors.muted} size="small" />
          </View>
        ) : undefined
      }
      ListHeaderComponent={listHeader}
      maxToRenderPerBatch={10}
      onEndReached={() => {
        if (!trimmedSearch) loadMore(filter);
      }}
      onEndReachedThreshold={0.35}
      onScrollBeginDrag={closeOpenSwipe}
      refreshControl={
        <RefreshControl
          onRefresh={() => {
            closeOpenSwipe();
            if (trimmedSearch) {
              setSearchRefreshNonce((n) => n + 1);
            } else {
              void refresh(filter);
            }
          }}
          refreshing={
            trimmedSearch
              ? remoteSearchState.loading
              : page.activity === "refreshing"
          }
          tintColor={colors.muted}
        />
      }
      removeClippedSubviews={Platform.OS === "android"}
      renderItem={renderItem}
      showsVerticalScrollIndicator={false}
      style={[styles.list, { backgroundColor: colors.bg }]}
      updateCellsBatchingPeriod={30}
      windowSize={7}
    />
  );

  return (
    <>
      {Platform.OS === "ios" ? (
        <LinksIosHeader
          activeInstanceId={activeInstance?.id}
          domain={scope.domain}
          hasUserFilters={hasUserFilters}
          instances={instances}
          knownDomains={knownDomains}
          onAddInstance={handleAddInstance}
          onCreateLink={handleCreateLink}
          onSearchCancel={handleSearchCancel}
          onSearchChange={handleSearchChange}
          onSelectDomain={setDomainFilter}
          onSelectSort={setSort}
          onSelectTag={setTagFilter}
          onSwitchInstance={switchInstance}
          searchPlaceholder={searchPlaceholder}
          showMultipleDomains={showMultipleDomains}
          sort={scope.sort}
          tag={scope.tag}
          tags={tags}
        />
      ) : (
        <>
          <Stack.Title large>Links</Stack.Title>
          <Stack.Screen
            options={{
              headerRight: () => (
                <View style={styles.androidHeaderActions}>
                  {instances.length > 1 ? (
                    <IconButton
                      accessibilityLabel="Switch instance"
                      onPress={() => setInstanceSheetOpen(true)}
                      size={36}
                      variant="ghost"
                    >
                      <Server color={colors.fg} size={18} strokeWidth={2} />
                    </IconButton>
                  ) : null}
                  <IconButton
                    accessibilityLabel="Sort and filter links"
                    onPress={() => setFilterSheetOpen(true)}
                    size={36}
                    variant={hasUserFilters ? "primary" : "ghost"}
                  >
                    <SlidersHorizontal
                      color={hasUserFilters ? colors.primaryFg : colors.fg}
                      size={17}
                      strokeWidth={2}
                    />
                  </IconButton>
                  <IconButton
                    accessibilityLabel="New link"
                    onPress={handleCreateLink}
                    size={36}
                    variant="primary"
                  >
                    <Plus
                      color={colors.primaryFg}
                      size={18}
                      strokeWidth={2.4}
                    />
                  </IconButton>
                </View>
              ),
            }}
          />
        </>
      )}

      {/* Keep FlatList as direct first child on compact screens so iOS UIKit binds
          the scroll view cleanly; expand to symmetric 2-column master-detail on
          regular width (iPhone Duo inner / iPad) with a fold-clear center gutter. */}
      {layout.isRegularWidth ? (
        <View style={[styles.splitContainer, { backgroundColor: colors.bg }]}>
          <View style={styles.splitPrimary}>{linksFlatList}</View>
          <View
            style={[
              styles.splitGutter,
              { width: layout.foldGap },
            ]}
          >
            <View
              style={[styles.splitDivider, { backgroundColor: colors.border }]}
            />
          </View>
          <SplitDetailPane
            link={activeDetailLink}
            onCleared={() => setSelectedSlug(null)}
            paddingRight={layout.paddingRight}
          />
        </View>
      ) : (
        linksFlatList
      )}

      {clipboard.offer.status === "available" ? (
        <ClipboardBanner
          onDismiss={clipboard.dismiss}
          onEdit={handleClipboardEdit}
          onQuickShorten={handleClipboardQuickShorten}
          quickBusy={quickBusy}
          url={clipboard.offer.previewUrl}
        />
      ) : null}

      <LinkActionsSheet
        link={actionLink}
        onClose={() => setActionLink(null)}
        onSelect={handleSheetAction}
        shortURL={actionLink ? getShortURL(actionLink) : ""}
      />

      <BottomSheet
        onClose={() => setFilterSheetOpen(false)}
        title="Sort & Filter"
        visible={filterSheetOpen}
      >
        <View style={styles.sheetSection}>
          <Text style={[styles.sheetSubhead, { color: colors.muted }]}>
            SORT ORDER
          </Text>
        </View>
        {SORT_OPTIONS.map((opt, idx) => (
          <View key={opt.value}>
            <ActionRow
              onPress={() => {
                setSort(opt.value);
                setFilterSheetOpen(false);
              }}
              title={opt.label}
              trailing={
                scope.sort === opt.value ? (
                  <Check color={colors.fg} size={16} strokeWidth={2.4} />
                ) : null
              }
            />
            {idx < SORT_OPTIONS.length - 1 ? <Hairline /> : null}
          </View>
        ))}

        {tags.length > 0 ? (
          <>
            <Hairline insetLeft={0} />
            <View style={styles.sheetSection}>
              <View style={styles.sheetSubheadRow}>
                <Hash color={colors.muted} size={12} strokeWidth={2.2} />
                <Text style={[styles.sheetSubhead, { color: colors.muted }]}>
                  FILTER BY TAG
                </Text>
              </View>
              <ScrollView
                contentContainerStyle={styles.sheetChips}
                horizontal
                showsHorizontalScrollIndicator={false}
              >
                <FilterPill
                  active={!scope.tag}
                  label="All"
                  onPress={() => {
                    setTagFilter(undefined);
                    setFilterSheetOpen(false);
                  }}
                />
                {tags.slice(0, 15).map((t) => (
                  <FilterPill
                    active={scope.tag === t.name}
                    count={t.count}
                    key={t.name}
                    label={`#${t.name}`}
                    onPress={() => {
                      setTagFilter(scope.tag === t.name ? undefined : t.name);
                      setFilterSheetOpen(false);
                    }}
                  />
                ))}
              </ScrollView>
            </View>
          </>
        ) : null}

        {showMultipleDomains ? (
          <>
            <Hairline insetLeft={0} />
            <View style={styles.sheetSection}>
              <View style={styles.sheetSubheadRow}>
                <Globe color={colors.muted} size={12} strokeWidth={2.2} />
                <Text style={[styles.sheetSubhead, { color: colors.muted }]}>
                  FILTER BY DOMAIN
                </Text>
              </View>
              <ScrollView
                contentContainerStyle={styles.sheetChips}
                horizontal
                showsHorizontalScrollIndicator={false}
              >
                <FilterPill
                  active={!scope.domain}
                  label="All"
                  onPress={() => {
                    setDomainFilter(undefined);
                    setFilterSheetOpen(false);
                  }}
                />
                {knownDomains.map((dom) => (
                  <FilterPill
                    active={scope.domain === dom}
                    key={dom}
                    label={dom}
                    mono
                    onPress={() => {
                      setDomainFilter(scope.domain === dom ? undefined : dom);
                      setFilterSheetOpen(false);
                    }}
                  />
                ))}
              </ScrollView>
            </View>
          </>
        ) : null}
      </BottomSheet>

      <InstanceSwitcherSheet
        onAddInstance={handleAddInstance}
        onClose={() => setInstanceSheetOpen(false)}
        visible={instanceSheetOpen}
      />
    </>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  splitContainer: {
    flex: 1,
    flexDirection: "row",
  },
  splitPrimary: {
    flex: 1,
  },
  splitGutter: {
    alignItems: "center",
  },
  splitDivider: {
    width: StyleSheet.hairlineWidth,
    flex: 1,
  },
  detailPane: {
    flex: 1,
  },
  detailPaneContent: {
    paddingTop: 8,
    paddingBottom: 40,
    flexGrow: 1,
  },
  detailEmpty: {
    flex: 1,
    justifyContent: "center",
    paddingVertical: 80,
  },
  listHeader: {
    gap: 10,
    paddingTop: 6,
    paddingBottom: 12,
  },
  chipsRow: {
    flexDirection: "row",
    gap: 8,
    paddingVertical: 2,
  },
  listContent: {
    paddingBottom: 40,
    flexGrow: 1,
  },
  listContentWithFloat: {
    paddingBottom: 96,
  },
  footerLoader: {
    paddingVertical: 20,
    alignItems: "center",
  },
  androidHeaderActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  sheetSection: {
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingTop: 12,
    paddingBottom: 8,
    gap: 10,
  },
  sheetSubheadRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  sheetSubhead: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.4,
  },
  sheetChips: {
    flexDirection: "row",
    gap: 8,
    paddingBottom: 4,
  },
});
