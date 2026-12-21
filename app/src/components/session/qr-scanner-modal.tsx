import { CameraView, useCameraPermissions } from "expo-camera";
import * as Haptics from "expo-haptics";
import { AlertCircle, X } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Linking, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { GlassSurface } from "@/components/ui";
import { parseConnectQRPayload } from "@/lib/formatters";
import { useI18n } from "@/lib/i18n/provider";
import { useAdaptiveLayout } from "@/lib/theme/layout";
import { BKLIT_RADIUS, BKLIT_SPACING } from "@/lib/theme/tokens";

interface QRScannerModalProps {
  visible: boolean;
  onClose: () => void;
  onScanned: (payload: { serverURL: string; token: string }) => void;
  onInvalidQR: () => void;
}

export function QRScannerModal({
  visible,
  onClose,
  onScanned,
  onInvalidQR,
}: QRScannerModalProps) {
  const layout = useAdaptiveLayout();
  const { t } = useI18n();
  const [permission, requestPermission] = useCameraPermissions();
  const [invalidBanner, setInvalidBanner] = useState(false);
  const handledRef = useRef(false);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reticleSize = Math.min(
    230,
    Math.max(140, Math.floor(Math.min(layout.width, layout.height) * 0.48))
  );

  useEffect(() => {
    if (visible) {
      handledRef.current = false;
      setInvalidBanner(false);
    }
    return () => {
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    };
  }, [visible]);

  if (!visible) return null;

  const permanentlyDenied = Boolean(
    permission && !permission.granted && !permission.canAskAgain
  );

  const handlePermissionAction = () => {
    if (permanentlyDenied) {
      Linking.openSettings().catch(() => {});
      return;
    }
    requestPermission().catch(() => {});
  };

  const handleBarcode = ({ data }: { data: string }) => {
    if (handledRef.current) return;
    const parsed = parseConnectQRPayload(data);
    if (!parsed) {
      handledRef.current = true;
      setInvalidBanner(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(
        () => {}
      );
      onInvalidQR();
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
      resetTimerRef.current = setTimeout(() => {
        handledRef.current = false;
        setInvalidBanner(false);
      }, 2200);
      return;
    }
    handledRef.current = true;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
      () => {}
    );
    onScanned(parsed);
    onClose();
  };

  return (
    <Modal
      animationType="slide"
      onRequestClose={onClose}
      presentationStyle="fullScreen"
      visible={visible}
    >
      <SafeAreaView
        edges={["top", "right", "bottom", "left"]}
        style={[styles.safe, { backgroundColor: "#000000" }]}
      >
        <View style={styles.topBar}>
          <Text style={styles.title}>{t("connect.scanner_title")}</Text>
          <Pressable
            accessibilityLabel={t("connect.scanner_close")}
            accessibilityRole="button"
            hitSlop={10}
            onPress={onClose}
          >
            <GlassSurface
              fallbackBackgroundColor="rgba(255,255,255,0.16)"
              glassStyle="clear"
              hideFallbackBorder
              interactive
              style={styles.closeBtn}
            >
              <X color="#ffffff" size={20} strokeWidth={2.2} />
            </GlassSurface>
          </Pressable>
        </View>

        {!permission?.granted ? (
          <View style={styles.permissionBox}>
            <Text style={styles.permTitle}>
              {t("connect.scanner_camera_title")}
            </Text>
            <Text style={styles.permDesc}>
              {permanentlyDenied
                ? t("connect.scanner_camera_denied")
                : t("connect.scanner_camera_prompt")}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={handlePermissionAction}
              style={({ pressed }) => [
                styles.permBtn,
                { opacity: pressed ? 0.8 : 1 },
              ]}
            >
              <Text style={styles.permBtnLabel}>
                {permanentlyDenied
                  ? t("connect.scanner_open_settings")
                  : t("common.continue")}
              </Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.cameraWrap}>
            <CameraView
              barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
              facing="back"
              onBarcodeScanned={handleBarcode}
              style={StyleSheet.absoluteFill}
            />
            {invalidBanner ? (
              <View pointerEvents="none" style={styles.errorOverlay}>
                <View style={styles.errorPill}>
                  <AlertCircle color="#ffffff" size={14} strokeWidth={2.2} />
                  <Text style={styles.errorPillText}>
                    {t("connect.scanner_invalid")}
                  </Text>
                </View>
              </View>
            ) : null}
            <View pointerEvents="none" style={styles.reticleWrap}>
              <View
                style={[
                  styles.reticle,
                  {
                    width: reticleSize,
                    height: reticleSize,
                  },
                ]}
              />
              <GlassSurface
                fallbackBackgroundColor="rgba(0,0,0,0.58)"
                glassStyle="clear"
                hideFallbackBorder
                style={styles.hintPill}
              >
                <Text style={styles.hint}>{t("connect.scanner_hint")}</Text>
              </GlassSurface>
            </View>
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: BKLIT_SPACING.screen,
    paddingVertical: 12,
  },
  title: {
    color: "#ffffff",
    fontSize: 17,
    fontWeight: "600",
    letterSpacing: -0.2,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  permissionBox: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    gap: 14,
  },
  permTitle: {
    color: "#ffffff",
    fontSize: 19,
    fontWeight: "700",
  },
  permDesc: {
    color: "#a3a3a3",
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
    marginBottom: 4,
  },
  permBtn: {
    minWidth: 168,
    minHeight: 46,
    paddingHorizontal: 22,
    borderRadius: BKLIT_RADIUS.control,
    borderCurve: "continuous",
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
  },
  permBtnLabel: {
    color: "#0a0a0a",
    fontSize: 15,
    fontWeight: "600",
  },
  cameraWrap: {
    flex: 1,
    overflow: "hidden",
    borderRadius: BKLIT_RADIUS.card,
    margin: BKLIT_SPACING.screen,
  },
  errorOverlay: {
    position: "absolute",
    top: 16,
    left: 16,
    right: 16,
    alignItems: "center",
    zIndex: 10,
  },
  errorPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: "rgba(239, 68, 68, 0.92)",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  errorPillText: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "600",
  },
  reticleWrap: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
    gap: 20,
  },
  reticle: {
    borderRadius: 24,
    borderCurve: "continuous",
    borderWidth: 2,
    borderColor: "#ffffff",
    backgroundColor: "rgba(0,0,0,0.08)",
  },
  hintPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    overflow: "hidden",
  },
  hint: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "600",
  },
});
