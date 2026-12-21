import { File, Paths } from "expo-file-system";
import { router, Stack, useLocalSearchParams } from "expo-router";
import * as Sharing from "expo-sharing";
import { Copy, Share2 } from "lucide-react-native";
import { useCallback, useMemo, useRef, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import QRCode from "react-native-qrcode-svg";
import {
  BklitButton,
  BklitCard,
  MONO_FONT,
  ModalSheetContainer,
  ModalSheetHeader,
  SlidingSegmentedControl,
  useToast,
  type SegmentOption,
} from "@/components/ui";
import { copyAppText } from "@/lib/clipboard";
import { displayShortURL } from "@/lib/formatters";
import { useI18n } from "@/lib/i18n/provider";
import { useAdaptiveLayout } from "@/lib/theme/layout";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_RADIUS, getPaletteDefinition } from "@/lib/theme/tokens";

type QRStyleMode = "classic" | "tinted";

type QRCodeHandle = {
  toDataURL: (callback: (data: string) => void) => void;
};

export default function QRCodeScreen() {
  return (
    <ModalSheetContainer>
      <QRCodeContent />
    </ModalSheetContainer>
  );
}

function QRCodeContent() {
  const { shortURL = "", slug = "link" } = useLocalSearchParams<{
    shortURL?: string;
    slug?: string;
  }>();

  const { colors, paletteId } = useAppTheme();
  const { t } = useI18n();
  const layout = useAdaptiveLayout();
  const toast = useToast();
  const qrRef = useRef<QRCodeHandle | null>(null);
  const [sharing, setSharing] = useState(false);
  const [qrStyle, setQrStyle] = useState<QRStyleMode>("classic");

  const styleOptions = useMemo<readonly SegmentOption<QRStyleMode>[]>(
    () => [
      { value: "classic", label: t("qr.style_classic") },
      { value: "tinted", label: t("qr.style_palette") },
    ],
    [t]
  );

  // Always use the light-mode primary swatch against the white QR quiet zone so
  // Dark Monochrome (#fafafa) and bright dark-mode hues stay high-contrast and scannable.
  const tintedFgColor = getPaletteDefinition(paletteId).light[0];
  const qrFgColor = qrStyle === "tinted" ? tintedFgColor : "#0a0a0a";
  const sideBySide = layout.isRegularWidth || layout.isCompactHeight;
  const qrSize = layout.isCompactHeight ? 168 : 220;

  const handleClose = useCallback(() => {
    router.back();
  }, []);

  const handleCopy = async () => {
    if (!shortURL) return;
    await copyAppText(shortURL);
    toast.show(t("links.copied"));
  };

  const handleShareQR = async () => {
    if (!shortURL || !qrRef.current || sharing) return;
    setSharing(true);
    try {
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        toast.show(t("qr.sharing_unavailable"), "error");
        return;
      }
      const base64 = await new Promise<string>((resolve) => {
        qrRef.current?.toDataURL((data) => resolve(data));
      });
      const safeName = slug.replace(/[^a-zA-Z0-9_-]/g, "_") || "sink";
      const file = new File(Paths.cache, `sink-qr-${safeName}.png`);
      await file.write(base64, { encoding: "base64" });
      await Sharing.shareAsync(file.uri, {
        mimeType: "image/png",
        UTI: "public.png",
        dialogTitle: t("qr.share_dialog_title"),
      });
    } catch {
      toast.show(t("qr.export_failed"), "error");
    } finally {
      setSharing(false);
    }
  };

  const qrCard = (
    <BklitCard padded style={[styles.qrCard, sideBySide && styles.flexCol]}>
      <View style={styles.quietZone}>
        {shortURL ? (
          <QRCode
            backgroundColor="#ffffff"
            color={qrFgColor}
            ecl="M"
            getRef={(ref) => {
              qrRef.current = ref as QRCodeHandle | null;
            }}
            quietZone={12}
            size={qrSize}
            value={shortURL}
          />
        ) : null}
      </View>

      {!sideBySide ? (
        <Pressable
          onPress={handleCopy}
          style={({ pressed }) => [
            styles.urlPill,
            {
              backgroundColor: colors.surfaceMuted,
              opacity: pressed ? 0.7 : 1,
            },
          ]}
        >
          <Text
            ellipsizeMode="middle"
            numberOfLines={1}
            style={[styles.urlText, { color: colors.fg }]}
          >
            {displayShortURL(shortURL)}
          </Text>
          <Copy color={colors.muted} size={14} strokeWidth={2} />
        </Pressable>
      ) : null}
    </BklitCard>
  );

  return (
    <>
      {Platform.OS === "ios" ? (
        <>
          <Stack.Title>{t("qr.title")}</Stack.Title>
          <Stack.Toolbar placement="left">
            <Stack.Toolbar.Button
              accessibilityLabel={t("common.close")}
              icon="xmark"
              onPress={handleClose}
            >
              {t("common.close")}
            </Stack.Toolbar.Button>
          </Stack.Toolbar>
        </>
      ) : (
        <ModalSheetHeader onClose={handleClose} title={t("qr.title")} />
      )}

      <ScrollView
        contentContainerStyle={[
          styles.scrollBody,
          {
            paddingLeft: layout.paddingLeft,
            paddingRight: layout.paddingRight,
            paddingBottom: 20,
          },
        ]}
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
        style={styles.flex}
      >
        {sideBySide ? (
          <View style={[styles.splitRow, { gap: layout.foldGap }]}>
            {qrCard}
            <View style={styles.splitControls}>
              <SlidingSegmentedControl
                onChange={setQrStyle}
                options={styleOptions}
                size="sm"
                value={qrStyle}
              />

              <Pressable
                onPress={handleCopy}
                style={({ pressed }) => [
                  styles.urlPill,
                  {
                    backgroundColor: colors.surfaceMuted,
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
              >
                <Text
                  ellipsizeMode="middle"
                  numberOfLines={1}
                  style={[styles.urlText, { color: colors.fg }]}
                >
                  {displayShortURL(shortURL)}
                </Text>
                <Copy color={colors.muted} size={14} strokeWidth={2} />
              </Pressable>

              <BklitButton
                disabled={!shortURL}
                fullWidth
                icon={
                  <Share2 color={colors.primaryFg} size={16} strokeWidth={2.2} />
                }
                label={t("qr.share_or_save")}
                loading={sharing}
                onPress={handleShareQR}
                size="lg"
              />
            </View>
          </View>
        ) : (
          <>
            <SlidingSegmentedControl
              onChange={setQrStyle}
              options={styleOptions}
              size="sm"
              style={styles.styleSwitch}
              value={qrStyle}
            />
            {qrCard}
            <View style={styles.compactAction}>
              <BklitButton
                disabled={!shortURL}
                fullWidth
                icon={
                  <Share2 color={colors.primaryFg} size={16} strokeWidth={2.2} />
                }
                label={t("qr.share_or_save")}
                loading={sharing}
                onPress={handleShareQR}
                size="lg"
              />
            </View>
          </>
        )}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrollBody: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingTop: 16,
    gap: 16,
  },
  splitRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
  },
  flexCol: {
    flex: 1,
  },
  splitControls: {
    flex: 1,
    gap: 14,
    justifyContent: "center",
  },
  styleSwitch: {
    width: 210,
  },
  qrCard: {
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    gap: 18,
    paddingVertical: 24,
  },
  quietZone: {
    backgroundColor: "#ffffff",
    padding: 12,
    borderRadius: BKLIT_RADIUS.card - 4,
    borderCurve: "continuous",
  },
  urlPill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: BKLIT_RADIUS.pill,
    maxWidth: "100%",
  },
  urlText: {
    fontFamily: MONO_FONT,
    fontSize: 13,
    fontWeight: "600",
    flexShrink: 1,
  },
  compactAction: {
    width: "100%",
    paddingTop: 4,
  },
});
