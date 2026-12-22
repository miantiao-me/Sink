import { router, Stack, useLocalSearchParams } from "expo-router";
import { Link2, Pencil } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import {
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { LinkDetailContent } from "@/components/links/link-detail-content";
import { EmptyState, IconButton, LinkDetailSkeleton } from "@/components/ui";
import { APIError, type SinkLink } from "@/lib/api/types";
import { useLinksStore } from "@/lib/links/provider";
import { useSession } from "@/lib/session/provider";
import { useAdaptiveLayout } from "@/lib/theme/layout";
import { useAppTheme } from "@/lib/theme/provider";

export default function LinkDetailScreen() {
  const { id, slug: slugParam } = useLocalSearchParams<{
    id?: string;
    slug?: string;
  }>();
  const { colors } = useAppTheme();
  const layout = useAdaptiveLayout();
  const { api, handleAuthFailure } = useSession();
  const { findLinkById, findLinkBySlug, fetchLinkBySlug, upsertLocal } =
    useLinksStore();

  const cachedLink =
    (id ? findLinkById(id) : undefined) ??
    (slugParam ? findLinkBySlug(slugParam) : undefined);

  const [fetchedLink, setFetchedLink] = useState<SinkLink | null>(null);
  const [resolving, setResolving] = useState(
    () => !cachedLink && Boolean(slugParam || id)
  );
  const [refreshing, setRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const link = cachedLink ?? fetchedLink ?? undefined;

  const handleRefresh = useCallback(async () => {
    const slug = link?.slug ?? slugParam;
    if (!slug) return;
    setRefreshing(true);
    setRefreshKey((k) => k + 1);
    try {
      if (api) {
        const fresh = await api.queryLink(slug);
        upsertLocal(fresh, { insertIntoList: false });
        setFetchedLink(fresh);
      }
    } catch (err) {
      if (err instanceof APIError && err.code === "unauthorized") {
        handleAuthFailure();
      }
    } finally {
      setRefreshing(false);
    }
  }, [api, handleAuthFailure, link?.slug, slugParam, upsertLocal]);

  useEffect(() => {
    if (cachedLink) {
      setResolving(false);
      return;
    }
    const targetSlug = slugParam ?? id;
    if (!targetSlug) {
      setResolving(false);
      return;
    }
    const controller = new AbortController();
    setResolving(true);
    fetchLinkBySlug(targetSlug, controller.signal).then((found) => {
      if (controller.signal.aborted) return;
      setFetchedLink(found);
      setResolving(false);
    });
    return () => controller.abort();
  }, [cachedLink, fetchLinkBySlug, id, slugParam]);

  const contentInsets = {
    paddingLeft: layout.paddingLeft,
    paddingRight: layout.paddingRight,
  };

  if (resolving) {
    return (
      <>
        <Stack.Title>{slugParam ? `/${slugParam}` : "Link"}</Stack.Title>
        <ScrollView
          contentContainerStyle={[styles.content, contentInsets]}
          contentInsetAdjustmentBehavior="automatic"
          style={{ backgroundColor: colors.bg }}
        >
          <LinkDetailSkeleton />
        </ScrollView>
      </>
    );
  }

  if (!link) {
    return (
      <>
        <Stack.Title>Link</Stack.Title>
        <View
          style={[
            styles.missingWrap,
            contentInsets,
            { backgroundColor: colors.bg },
          ]}
        >
          <EmptyState
            actionLabel="Go Back"
            description="This link may have been deleted or moved."
            icon={<Link2 color={colors.muted} size={22} strokeWidth={1.8} />}
            onAction={() => router.back()}
            title="Link unavailable"
          />
        </View>
      </>
    );
  }

  const openEditor = () =>
    router.push({
      pathname: "/link-editor",
      params: { id: link.id, slug: link.slug },
    });

  return (
    <>
      <Stack.Title>{`/${link.slug}`}</Stack.Title>

      {Platform.OS === "ios" ? (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button
            accessibilityLabel="Edit link"
            icon="pencil"
            onPress={openEditor}
          >
            Edit
          </Stack.Toolbar.Button>
        </Stack.Toolbar>
      ) : (
        <Stack.Screen
          options={{
            headerRight: () => (
              <IconButton
                accessibilityLabel="Edit link"
                onPress={openEditor}
                size={36}
                variant="ghost"
              >
                <Pencil color={colors.fg} size={18} strokeWidth={2} />
              </IconButton>
            ),
          }}
        />
      )}

      <ScrollView
        contentContainerStyle={[styles.content, contentInsets]}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={
          <RefreshControl
            onRefresh={handleRefresh}
            refreshing={refreshing}
            tintColor={colors.muted}
          />
        }
        showsVerticalScrollIndicator={false}
        style={{ backgroundColor: colors.bg }}
      >
        <LinkDetailContent
          foldGap={layout.foldGap}
          link={link}
          onDeleted={() => router.back()}
          refreshKey={refreshKey}
          twoColumn={layout.isRegularWidth}
        />
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  missingWrap: {
    flex: 1,
    justifyContent: "center",
  },
  content: {
    paddingTop: 10,
    paddingBottom: 36,
  },
});
