import { Check } from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  BklitCard,
  GroupedListRow,
  MONO_FONT,
  ModalSheetContainer,
  ModalSheetHeader,
  SearchInput,
} from "@/components/ui";
import { APIError, isAbortError } from "@/lib/api/types";
import { useI18n } from "@/lib/i18n/provider";
import { useLinksStore } from "@/lib/links/provider";
import { useSession } from "@/lib/session/provider";
import { useAdaptiveLayout } from "@/lib/theme/layout";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_SPACING } from "@/lib/theme/tokens";

const ALL_SENTINEL = "__ALL__";

interface LinkFilterModalProps {
  visible: boolean;
  topSlugs?: string[];
  selectedSlug?: string;
  onSelect: (slug?: string) => void;
  onClose: () => void;
}

export function LinkFilterModal(props: LinkFilterModalProps) {
  return (
    <Modal
      animationType="slide"
      onRequestClose={props.onClose}
      presentationStyle="pageSheet"
      visible={props.visible}
    >
      <ModalSheetContainer>
        <LinkFilterContent {...props} />
      </ModalSheetContainer>
    </Modal>
  );
}

function LinkFilterContent({
  visible,
  topSlugs = [],
  selectedSlug,
  onSelect,
  onClose,
}: LinkFilterModalProps) {
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const layout = useAdaptiveLayout();
  const { api, handleAuthFailure } = useSession();
  const { pages } = useLinksStore();

  const [query, setQuery] = useState("");
  const [remoteSlugs, setRemoteSlugs] = useState<string[] | null>(null);
  const [searching, setSearching] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!visible) {
      setQuery("");
      setRemoteSlugs(null);
      setSearching(false);
    }
  }, [api, visible]);

  const localSlugs = useMemo(() => {
    const set = new Set<string>();
    if (selectedSlug) set.add(selectedSlug);
    for (const s of topSlugs) {
      const clean = s.replace(/^\/+/, "");
      if (clean) set.add(clean);
    }
    for (const link of pages.all.links) set.add(link.slug);
    for (const link of pages.active.links) set.add(link.slug);
    for (const link of pages.expired.links) set.add(link.slug);
    return Array.from(set);
  }, [
    pages.active.links,
    pages.all.links,
    pages.expired.links,
    selectedSlug,
    topSlugs,
  ]);

  // Query server-side search so instances with >100 links are fully filterable.
  useEffect(() => {
    abortRef.current?.abort();
    const trimmed = query.trim();
    if (!visible || !trimmed || !api) {
      setRemoteSlugs(null);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setSearching(true);

    const timer = setTimeout(async () => {
      try {
        const links = await api.searchLinks({
          q: trimmed,
          status: "all",
          limit: 40,
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setRemoteSlugs(links.map((l) => l.slug));
          setSearching(false);
        }
      } catch (err) {
        if (isAbortError(err)) return;
        if (err instanceof APIError && err.code === "unauthorized") {
          handleAuthFailure();
        }
        if (!controller.signal.aborted) {
          setRemoteSlugs(null);
          setSearching(false);
        }
      }
    }, 200);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [api, handleAuthFailure, query, visible]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return localSlugs;
    if (remoteSlugs !== null) return remoteSlugs;
    return localSlugs.filter((s) => s.toLowerCase().includes(q));
  }, [localSlugs, query, remoteSlugs]);

  const choose = (slug?: string) => {
    onSelect(slug);
    setQuery("");
    onClose();
  };

  return (
    <>
      <ModalSheetHeader
        onClose={onClose}
        title={t("analytics.filter_by_link")}
      />

      <View
        style={[
          styles.searchWrap,
          {
            paddingLeft: layout.paddingLeft,
            paddingRight: layout.paddingRight,
          },
        ]}
      >
        <SearchInput
          onChangeText={setQuery}
          placeholder={t("analytics.filter_modal.search")}
          value={query}
        />
        {searching ? (
          <View style={styles.searchingRow}>
            <ActivityIndicator color={colors.muted} size="small" />
            <Text style={[styles.searchingText, { color: colors.muted }]}>
              {t("analytics.filter_modal.searching")}
            </Text>
          </View>
        ) : null}
      </View>

      <FlatList
        contentContainerStyle={[
          styles.list,
          {
            paddingLeft: layout.paddingLeft,
            paddingRight: layout.paddingRight,
            paddingBottom: Math.max(40, layout.insets.bottom + 20),
          },
        ]}
        data={query.trim() ? filtered : [ALL_SENTINEL, ...filtered]}
        keyboardDismissMode="on-drag"
        keyExtractor={(item) => item}
        ListEmptyComponent={
          <BklitCard padded>
            <Text style={[styles.empty, { color: colors.muted }]}>
              {t("analytics.filter_modal.empty")}
            </Text>
          </BklitCard>
        }
        renderItem={({ item, index }) => {
          const isAll = item === ALL_SENTINEL;
          const totalLen = query.trim() ? filtered.length : filtered.length + 1;
          const active = isAll ? !selectedSlug : selectedSlug === item;
          return (
            <GroupedListRow
              isFirst={index === 0}
              isLast={index === totalLen - 1}
            >
              <Pressable
                onPress={() => choose(isAll ? undefined : item)}
                style={({ pressed }) => [
                  styles.row,
                  {
                    backgroundColor: pressed
                      ? colors.surfacePressed
                      : "transparent",
                  },
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.rowLabel,
                    !isAll && styles.mono,
                    { color: colors.fg, fontWeight: active ? "600" : "400" },
                  ]}
                >
                  {isAll ? t("analytics.filter_modal.all_links") : `/${item}`}
                </Text>
                {active ? (
                  <Check color={colors.fg} size={16} strokeWidth={2.3} />
                ) : null}
              </Pressable>
            </GroupedListRow>
          );
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  searchWrap: {
    paddingTop: 12,
    paddingBottom: 12,
    gap: 8,
  },
  searchingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 4,
  },
  searchingText: {
    fontSize: 12,
  },
  list: {
    paddingBottom: 40,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingVertical: 13,
    minHeight: 48,
  },
  rowLabel: {
    fontSize: 15,
    flex: 1,
  },
  mono: {
    fontFamily: MONO_FONT,
    fontSize: 14,
  },
  empty: {
    fontSize: 14,
    textAlign: "center",
  },
});
