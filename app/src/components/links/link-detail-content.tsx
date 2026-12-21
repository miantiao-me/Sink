import { Image } from "expo-image";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import {
  Copy,
  ExternalLink,
  EyeOff,
  Globe,
  Link2,
  Lock,
  Pencil,
  QrCode,
  Radio,
  Share2,
  ShieldAlert,
  Smartphone,
  Trash2,
} from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, Share, StyleSheet, Text, View } from "react-native";
import { LinkInlineChart } from "@/components/links/link-inline-chart";
import {
  ActionRow,
  BklitCard,
  Favicon,
  Hairline,
  MONO_FONT,
  SectionLabel,
  useToast,
  ValueRow,
} from "@/components/ui";
import type { SinkLink } from "@/lib/api/types";
import { copyAppText } from "@/lib/clipboard";
import {
  buildShortURL,
  countryFlag,
  displayShortURL,
  formatDestinationPreview,
  formatDetailTimestamp,
  formatExpirationStatus,
  resolveAssetURL,
} from "@/lib/formatters";
import type { AppMessageKey } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";
import { confirmDeleteLink } from "@/lib/links/actions";
import { useLinksStore } from "@/lib/links/provider";
import { useSession } from "@/lib/session/provider";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_RADIUS, BKLIT_SPACING } from "@/lib/theme/tokens";

interface LinkDetailContentProps {
  link: SinkLink;
  refreshKey?: number;
  /** Splits cards into two symmetric columns on regular width to keep the fold clear. */
  twoColumn?: boolean;
  foldGap?: number;
  /** Surfaces an inline Edit action when rendered inside a split detail pane. */
  showInlineEditAction?: boolean;
  onDeleted?: () => void;
}

export function LinkDetailContent({
  link,
  refreshKey = 0,
  twoColumn = false,
  foldGap = 20,
  showInlineEditAction = false,
  onDeleted,
}: LinkDetailContentProps) {
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const { serverURL, serverDisplay, instanceConfig } = useSession();
  const { counters, deleteLink } = useLinksStore();
  const toast = useToast();

  const shortURL = buildShortURL(serverURL, link.slug, link.domain);
  const expStatus = formatExpirationStatus(link.expiration);
  const featureBadges = collectFeatureBadges(
    link,
    colors.muted,
    colors.warning,
    t
  );
  const geoEntries = link.geo ? Object.entries(link.geo) : [];
  const hasRouting = Boolean(link.apple || link.google || geoEntries.length > 0);
  const ogImageUri = resolveAssetURL(serverURL, link.image);
  const hasOgPreview = Boolean(link.title || link.description || ogImageUri);
  const lifetimeVisits = counters[link.id]?.visits;

  const handleCopy = async () => {
    await copyAppText(shortURL);
    toast.show(t("links.copied"));
  };

  const handleShare = async () => {
    try {
      await Share.share({ message: shortURL, url: shortURL });
    } catch {
      // User dismissed native share sheet.
    }
  };

  const handleOpen = () => {
    WebBrowser.openBrowserAsync(link.url);
  };

  const handleEdit = () => {
    if (instanceConfig?.previewMode) {
      toast.show(t("links.preview_no_edit"), "error");
      return;
    }
    router.push({
      pathname: "/link-editor",
      params: { id: link.id, slug: link.slug },
    });
  };

  const handleDelete = () => {
    if (instanceConfig?.previewMode) {
      toast.show(t("links.preview_no_delete"), "error");
      return;
    }
    confirmDeleteLink({
      link,
      serverDisplay,
      deleteLink,
      onSuccess: () => {
        toast.show(t("links.deleted"));
        onDeleted?.();
      },
      onError: (message) =>
        toast.show(message || t("links.delete_failed"), "error"),
    });
  };

  const heroCard = (
    <BklitCard padded>
      <View style={styles.hero}>
        <Favicon
          customFavicon={link.favicon}
          radius={16}
          size={56}
          url={link.url}
        />

        <Pressable
          onPress={handleCopy}
          style={({ pressed }) => [
            styles.heroUrlWrap,
            { opacity: pressed ? 0.65 : 1 },
          ]}
        >
          <Text
            ellipsizeMode="middle"
            numberOfLines={1}
            style={[styles.heroUrl, { color: colors.fg }]}
          >
            {displayShortURL(shortURL)}
          </Text>
        </Pressable>

        <Pressable
          onPress={handleOpen}
          style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1 })}
        >
          <Text
            ellipsizeMode="middle"
            numberOfLines={2}
            style={[styles.heroDest, { color: colors.muted }]}
          >
            {formatDestinationPreview(link.url)}
          </Text>
        </Pressable>

        {expStatus || link.password ? (
          <View style={styles.statusRow}>
            {expStatus ? (
              <View
                style={[
                  styles.statusPill,
                  {
                    backgroundColor: expStatus.expired
                      ? colors.negativeBg
                      : colors.surfaceMuted,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.statusPillText,
                    {
                      color: expStatus.expired ? colors.negative : colors.muted,
                    },
                  ]}
                >
                  {expStatus.label}
                </Text>
              </View>
            ) : null}
            {link.password ? (
              <View
                style={[
                  styles.statusPill,
                  { backgroundColor: colors.surfaceMuted },
                ]}
              >
                <Lock color={colors.muted} size={11} strokeWidth={2.2} />
                <Text style={[styles.statusPillText, { color: colors.muted }]}>
                  {t("detail.password_protected")}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={styles.heroActions}>
          <QuickActionButton
            icon={<Copy color={colors.fg} size={16} strokeWidth={2} />}
            label={t("common.copy")}
            onPress={handleCopy}
          />
          <QuickActionButton
            icon={<Share2 color={colors.fg} size={16} strokeWidth={2} />}
            label={t("common.share")}
            onPress={handleShare}
          />
          <QuickActionButton
            icon={<QrCode color={colors.fg} size={16} strokeWidth={2} />}
            label={t("detail.qr_short")}
            onPress={() =>
              router.push({
                pathname: "/qr-code",
                params: { shortURL, slug: link.slug },
              })
            }
          />
          {showInlineEditAction ? (
            <QuickActionButton
              icon={<Pencil color={colors.fg} size={16} strokeWidth={2} />}
              label={t("common.edit")}
              onPress={handleEdit}
            />
          ) : (
            <QuickActionButton
              icon={<ExternalLink color={colors.fg} size={16} strokeWidth={2} />}
              label={t("common.open")}
              onPress={handleOpen}
            />
          )}
        </View>
      </View>
    </BklitCard>
  );

  const chartCard = (
    <LinkInlineChart
      lifetimeVisits={lifetimeVisits}
      linkId={link.id}
      onOpenFullAnalytics={() =>
        router.navigate({
          pathname: "/(tabs)/analytics",
          params: { slug: link.slug },
        })
      }
      refreshKey={refreshKey}
      slug={link.slug}
    />
  );

  const ogCard = hasOgPreview ? (
    <View>
      <SectionLabel>{t("detail.social_preview")}</SectionLabel>
      <BklitCard>
        {ogImageUri ? (
          <Image
            contentFit="cover"
            source={{ uri: ogImageUri }}
            style={[styles.ogBanner, { backgroundColor: colors.surfaceMuted }]}
            transition={150}
          />
        ) : null}
        <View style={styles.ogBody}>
          <Text
            numberOfLines={1}
            style={[styles.ogDomain, { color: colors.subtle }]}
          >
            {displayShortURL(shortURL)}
          </Text>
          {link.title ? (
            <Text
              numberOfLines={2}
              style={[styles.ogTitle, { color: colors.fg }]}
            >
              {link.title}
            </Text>
          ) : null}
          {link.description ? (
            <Text
              numberOfLines={3}
              style={[styles.ogDesc, { color: colors.muted }]}
            >
              {link.description}
            </Text>
          ) : null}
        </View>
      </BklitCard>
    </View>
  ) : null;

  const routingCard = hasRouting ? (
    <View>
      <SectionLabel>{t("detail.redirects")}</SectionLabel>
      <BklitCard>
        {link.apple ? (
          <ValueRow
            label={t("detail.app_store")}
            mono
            onPress={() => WebBrowser.openBrowserAsync(link.apple!)}
            value={formatDestinationPreview(link.apple)}
          />
        ) : null}
        {link.apple && (link.google || geoEntries.length > 0) ? (
          <Hairline />
        ) : null}
        {link.google ? (
          <ValueRow
            label={t("detail.google_play")}
            mono
            onPress={() => WebBrowser.openBrowserAsync(link.google!)}
            value={formatDestinationPreview(link.google)}
          />
        ) : null}
        {link.google && geoEntries.length > 0 ? <Hairline /> : null}
        {geoEntries.map(([code, dest], idx) => (
          <View key={code}>
            <ValueRow
              label={`${countryFlag(code)} ${code}`}
              mono
              onPress={() => WebBrowser.openBrowserAsync(dest)}
              value={formatDestinationPreview(dest)}
            />
            {idx < geoEntries.length - 1 ? <Hairline /> : null}
          </View>
        ))}
      </BklitCard>
    </View>
  ) : null;

  const detailsCard = (
    <View>
      <SectionLabel>{t("detail.details")}</SectionLabel>
      <BklitCard>
        <ValueRow
          label={t("detail.destination")}
          mono
          onPress={handleOpen}
          value={link.url}
        />
        {link.domain ? (
          <>
            <Hairline />
            <ValueRow label={t("detail.domain")} mono value={link.domain} />
          </>
        ) : null}
        {link.createdAt ? (
          <>
            <Hairline />
            <ValueRow
              label={t("detail.created")}
              value={formatDetailTimestamp(link.createdAt)}
            />
          </>
        ) : null}
        {link.updatedAt ? (
          <>
            <Hairline />
            <ValueRow
              label={t("detail.updated")}
              value={formatDetailTimestamp(link.updatedAt)}
            />
          </>
        ) : null}
        {link.expiration && link.expiration > 0 ? (
          <>
            <Hairline />
            <ValueRow
              label={t("detail.expires")}
              value={formatDetailTimestamp(link.expiration)}
            />
          </>
        ) : null}
        {link.comment ? (
          <>
            <Hairline />
            <ValueRow label={t("detail.comment")} value={link.comment} />
          </>
        ) : null}
        {link.tags && link.tags.length > 0 ? (
          <>
            <Hairline />
            <ChipRow title={t("detail.tags")}>
              {link.tags.map((tag) => (
                <BadgeChip key={tag} label={`#${tag}`} />
              ))}
            </ChipRow>
          </>
        ) : null}
        {featureBadges.length > 0 ? (
          <>
            <Hairline />
            <ChipRow title={t("detail.behavior")}>
              {featureBadges.map((b) => (
                <BadgeChip
                  icon={b.icon}
                  key={b.label}
                  label={b.label}
                  warn={b.warn}
                />
              ))}
            </ChipRow>
          </>
        ) : null}
      </BklitCard>
    </View>
  );

  const deleteCard = (
    <BklitCard>
      <ActionRow
        destructive
        icon={<Trash2 color={colors.negative} size={16} strokeWidth={2} />}
        onPress={handleDelete}
        title={t("links.action_delete")}
      />
    </BklitCard>
  );

  if (twoColumn) {
    return (
      <View style={[styles.twoColRow, { gap: foldGap }]}>
        <View style={styles.col}>
          {heroCard}
          {routingCard}
          {detailsCard}
          {deleteCard}
        </View>
        <View style={styles.col}>
          {chartCard}
          {ogCard}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.singleCol}>
      {heroCard}
      {chartCard}
      {ogCard}
      {routingCard}
      {detailsCard}
      {deleteCard}
    </View>
  );
}

function collectFeatureBadges(
  link: SinkLink,
  muted: string,
  warning: string,
  t: (key: AppMessageKey, vars?: Record<string, string | number>) => string
): { label: string; icon: ReactNode; warn?: boolean }[] {
  const badges: { label: string; icon: ReactNode; warn?: boolean }[] = [];
  if (link.cloaking) {
    badges.push({
      label: t("detail.badge_cloaking"),
      icon: <EyeOff color={muted} size={12} strokeWidth={2.1} />,
    });
  }
  if (link.redirectWithQuery) {
    badges.push({
      label: t("detail.badge_pass_query"),
      icon: <Link2 color={muted} size={12} strokeWidth={2.1} />,
    });
  }
  if (link.disableOg) {
    badges.push({
      label: t("detail.badge_og_disabled"),
      icon: <EyeOff color={muted} size={12} strokeWidth={2.1} />,
    });
  }
  if (link.proxy) {
    badges.push({
      label: t("detail.badge_proxy"),
      icon: <Radio color={muted} size={12} strokeWidth={2.1} />,
    });
  }
  if (link.unsafe) {
    badges.push({
      label: t("detail.badge_unsafe"),
      icon: <ShieldAlert color={warning} size={12} strokeWidth={2.1} />,
      warn: true,
    });
  }
  if (link.apple || link.google) {
    badges.push({
      label: t("detail.badge_device_redirect"),
      icon: <Smartphone color={muted} size={12} strokeWidth={2.1} />,
    });
  }
  if (link.geo && Object.keys(link.geo).length > 0) {
    badges.push({
      label: t("detail.badge_geo", { count: Object.keys(link.geo).length }),
      icon: <Globe color={muted} size={12} strokeWidth={2.1} />,
    });
  }
  return badges;
}

function ChipRow({ title, children }: { title: string; children: ReactNode }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.chipSection}>
      <Text style={[styles.chipTitle, { color: colors.fg }]}>{title}</Text>
      <View style={styles.chipWrap}>{children}</View>
    </View>
  );
}

function BadgeChip({
  label,
  icon,
  warn,
}: {
  label: string;
  icon?: ReactNode;
  warn?: boolean;
}) {
  const { colors } = useAppTheme();
  return (
    <View
      style={[
        styles.chip,
        {
          backgroundColor: warn ? colors.warningBg : colors.surfaceMuted,
          borderColor: colors.border,
        },
      ]}
    >
      {icon}
      <Text
        style={[
          styles.chipText,
          { color: warn ? colors.warning : colors.fg },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

function QuickActionButton({
  icon,
  label,
  onPress,
}: {
  icon: ReactNode;
  label: string;
  onPress: () => void;
}) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.quickBtn,
        {
          backgroundColor: colors.surfaceMuted,
          borderColor: colors.border,
          opacity: pressed ? 0.72 : 1,
          transform: [{ scale: pressed ? 0.96 : 1 }],
        },
      ]}
    >
      {icon}
      <Text style={[styles.quickBtnLabel, { color: colors.fg }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  singleCol: {
    gap: 16,
  },
  twoColRow: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  col: {
    flex: 1,
    gap: 16,
  },
  hero: {
    alignItems: "center",
    gap: 8,
  },
  heroUrlWrap: {
    marginTop: 4,
  },
  heroUrl: {
    fontFamily: MONO_FONT,
    fontSize: 19,
    fontWeight: "700",
    letterSpacing: -0.3,
    textAlign: "center",
  },
  heroDest: {
    fontSize: 13,
    textAlign: "center",
    lineHeight: 18,
  },
  statusRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 6,
    marginTop: 2,
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BKLIT_RADIUS.pill,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: "600",
  },
  heroActions: {
    flexDirection: "row",
    gap: 8,
    width: "100%",
    marginTop: 8,
  },
  quickBtn: {
    flex: 1,
    minHeight: 54,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingVertical: 10,
    borderRadius: BKLIT_RADIUS.control,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
  },
  quickBtnLabel: {
    fontSize: 12,
    fontWeight: "600",
  },
  ogBanner: {
    width: "100%",
    aspectRatio: 1.91,
  },
  ogBody: {
    padding: BKLIT_SPACING.cardPad,
    gap: 4,
  },
  ogDomain: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    textTransform: "uppercase",
  },
  ogTitle: {
    fontSize: 15,
    fontWeight: "600",
    lineHeight: 20,
  },
  ogDesc: {
    fontSize: 13,
    lineHeight: 18,
  },
  chipSection: {
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingVertical: 12,
    gap: 8,
  },
  chipTitle: {
    fontSize: 15,
    fontWeight: "500",
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipText: {
    fontSize: 12,
    fontWeight: "500",
  },
});
