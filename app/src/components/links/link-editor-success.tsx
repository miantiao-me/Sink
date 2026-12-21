import { router } from "expo-router";
import { Check, Copy, Plus, QrCode, Share2 } from "lucide-react-native";
import {
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import QRCode from "react-native-qrcode-svg";
import {
  BklitButton,
  BklitCard,
  MONO_FONT,
  ModalSheetHeader,
  useToast,
} from "@/components/ui";
import type { SinkLink } from "@/lib/api/types";
import { copyAppText } from "@/lib/clipboard";
import { displayShortURL } from "@/lib/formatters";
import { useI18n } from "@/lib/i18n/provider";
import { useAdaptiveLayout } from "@/lib/theme/layout";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_RADIUS } from "@/lib/theme/tokens";

interface LinkEditorSuccessProps {
  link: SinkLink;
  shortURL: string;
  onCreateAnother: () => void;
}

export function LinkEditorSuccess({
  link,
  shortURL,
  onCreateAnother,
}: LinkEditorSuccessProps) {
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const layout = useAdaptiveLayout();
  const toast = useToast();
  const sideBySide = layout.isRegularWidth || layout.isCompactHeight;
  const qrSize = layout.isCompactHeight ? 136 : 164;

  const handleCopy = async () => {
    await copyAppText(shortURL);
    toast.show(t("links.copied"));
  };

  const handleShare = async () => {
    try {
      await Share.share({ message: shortURL, url: shortURL });
    } catch {
      // User cancelled share sheet.
    }
  };

  const qrColumn = (
    <BklitCard padded style={[styles.qrCard, sideBySide && styles.flex1]}>
      <View style={[styles.badgeRow, { backgroundColor: colors.positiveBg }]}>
        <Check color={colors.positive} size={15} strokeWidth={2.6} />
        <Text style={[styles.badgeText, { color: colors.positive }]}>
          {t("editor.success_copied")}
        </Text>
      </View>

      <Pressable
        onPress={() =>
          router.replace({
            pathname: "/qr-code",
            params: { shortURL, slug: link.slug },
          })
        }
        style={styles.quietZone}
      >
        <QRCode
          backgroundColor="#ffffff"
          color="#0a0a0a"
          ecl="M"
          quietZone={8}
          size={qrSize}
          value={shortURL}
        />
      </Pressable>

      <Pressable
        onPress={handleCopy}
        style={({ pressed }) => [
          styles.urlPill,
          {
            backgroundColor: colors.surfaceMuted,
            opacity: pressed ? 0.72 : 1,
          },
        ]}
      >
        <Text
          ellipsizeMode="middle"
          numberOfLines={1}
          style={[styles.url, { color: colors.fg }]}
        >
          {displayShortURL(shortURL)}
        </Text>
        <Copy color={colors.muted} size={14} strokeWidth={2} />
      </Pressable>
    </BklitCard>
  );

  const actionsColumn = (
    <View style={[styles.actions, sideBySide && styles.flex1]}>
      <BklitButton
        fullWidth
        icon={<Share2 color={colors.primaryFg} size={16} strokeWidth={2.2} />}
        label={t("editor.success_share")}
        onPress={handleShare}
        size="lg"
        variant="primary"
      />

      <View style={styles.secondaryRow}>
        <BklitButton
          icon={<QrCode color={colors.fg} size={15} strokeWidth={2} />}
          label={t("editor.success_full_qr")}
          onPress={() =>
            router.replace({
              pathname: "/qr-code",
              params: { shortURL, slug: link.slug },
            })
          }
          style={styles.flex1}
          variant="secondary"
        />
        <BklitButton
          icon={<Plus color={colors.fg} size={15} strokeWidth={2.2} />}
          label={t("links.new_link")}
          onPress={onCreateAnother}
          style={styles.flex1}
          variant="secondary"
        />
      </View>

      <BklitButton
        fullWidth
        label={t("editor.success_view_details")}
        onPress={() => {
          // Dismiss the root modal first so the detail screen pushes onto the
          // Links tab stack instead of nesting inside the modal sheet.
          if (router.canDismiss()) {
            router.dismiss();
          }
          requestAnimationFrame(() => {
            router.navigate({
              pathname: "/(tabs)/links/[id]",
              params: { id: link.id, slug: link.slug },
            });
          });
        }}
        variant="ghost"
      />
    </View>
  );

  return (
    <>
      {Platform.OS === "android" ? (
        <ModalSheetHeader
          onClose={() => router.back()}
          title={t("editor.created_title")}
        />
      ) : null}

      <ScrollView
        contentContainerStyle={[
          styles.body,
          {
            paddingLeft: layout.paddingLeft,
            paddingRight: layout.paddingRight,
            paddingBottom: 20,
          },
        ]}
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
        style={styles.flex1}
      >
        {sideBySide ? (
          <View style={[styles.splitRow, { gap: layout.foldGap }]}>
            {qrColumn}
            {actionsColumn}
          </View>
        ) : (
          <>
            {qrColumn}
            {actionsColumn}
          </>
        )}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  body: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 16,
    gap: 16,
  },
  splitRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BKLIT_RADIUS.pill,
  },
  badgeText: {
    fontSize: 13,
    fontWeight: "600",
  },
  qrCard: {
    width: "100%",
    maxWidth: 360,
    alignItems: "center",
    gap: 14,
    paddingVertical: 20,
  },
  quietZone: {
    backgroundColor: "#ffffff",
    padding: 10,
    borderRadius: BKLIT_RADIUS.card - 6,
    borderCurve: "continuous",
  },
  urlPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: BKLIT_RADIUS.pill,
    maxWidth: "100%",
  },
  url: {
    fontFamily: MONO_FONT,
    fontSize: 15,
    fontWeight: "700",
    letterSpacing: -0.2,
    flexShrink: 1,
  },
  actions: {
    width: "100%",
    maxWidth: 360,
    gap: 10,
  },
  secondaryRow: {
    flexDirection: "row",
    gap: 10,
  },
  flex1: { flex: 1 },
});
