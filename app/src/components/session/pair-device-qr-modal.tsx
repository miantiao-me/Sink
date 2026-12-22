import { Copy, ShieldAlert } from "lucide-react-native";
import { Modal, ScrollView, StyleSheet, Text, View } from "react-native";
import QRCode from "react-native-qrcode-svg";
import {
  BklitButton,
  BklitCard,
  MONO_FONT,
  ModalSheetContainer,
  ModalSheetHeader,
  useToast,
} from "@/components/ui";
import type { SavedInstance } from "@/lib/api/types";
import { copyAppText } from "@/lib/clipboard";
import { buildConnectQRPayload } from "@/lib/formatters";
import { useAdaptiveLayout } from "@/lib/theme/layout";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_RADIUS } from "@/lib/theme/tokens";

interface PairDeviceQRModalProps {
  instance: SavedInstance | null;
  onClose: () => void;
}

export function PairDeviceQRModal({
  instance,
  onClose,
}: PairDeviceQRModalProps) {
  if (!instance) return null;

  return (
    <Modal
      animationType="slide"
      onRequestClose={onClose}
      presentationStyle="pageSheet"
      visible
    >
      <ModalSheetContainer>
        <PairDeviceQRContent instance={instance} onClose={onClose} />
      </ModalSheetContainer>
    </Modal>
  );
}

function PairDeviceQRContent({
  instance,
  onClose,
}: {
  instance: SavedInstance;
  onClose: () => void;
}) {
  const { colors } = useAppTheme();
  const layout = useAdaptiveLayout();
  const toast = useToast();

  const payload = buildConnectQRPayload(instance.serverURL, instance.token);

  const handleCopyPayload = async () => {
    await copyAppText(payload);
    toast.show("Pairing link copied — keep it private");
  };

  return (
    <>
      <ModalSheetHeader
        onClose={onClose}
        subtitle={instance.serverDisplay}
        title="Pair Another Device"
      />

      <ScrollView
        contentContainerStyle={[
          styles.body,
          {
            paddingLeft: layout.paddingLeft,
            paddingRight: layout.paddingRight,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[
            styles.warningBanner,
            {
              backgroundColor: colors.warningBg,
              borderColor: colors.warning,
            },
          ]}
        >
          <ShieldAlert color={colors.warning} size={16} strokeWidth={2.2} />
          <Text style={[styles.warningText, { color: colors.fg }]}>
            Includes your Site Token. Scan only with your own device and do not
            share screenshots.
          </Text>
        </View>

        <BklitCard padded style={styles.qrCard}>
          <View style={styles.quietZone}>
            <QRCode
              backgroundColor="#ffffff"
              color="#0a0a0a"
              ecl="M"
              quietZone={12}
              size={layout.isCompactHeight ? 156 : 212}
              value={payload}
            />
          </View>

          <Text
            numberOfLines={1}
            style={[styles.hostLabel, { color: colors.fg }]}
          >
            {instance.serverDisplay}
          </Text>

          <Text style={[styles.steps, { color: colors.muted }]}>
            On your other phone or iPad, open Sink → Connect → Scan QR.
          </Text>
        </BklitCard>
      </ScrollView>

      <View
        style={[
          styles.bottomBar,
          {
            paddingLeft: layout.paddingLeft,
            paddingRight: layout.paddingRight,
            paddingBottom: Math.max(16, layout.insets.bottom + 10),
          },
        ]}
      >
        <BklitButton
          fullWidth
          icon={<Copy color={colors.fg} size={15} strokeWidth={2} />}
          label="Copy Pairing Link"
          onPress={handleCopyPayload}
          size="lg"
          variant="secondary"
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  body: {
    flexGrow: 1,
    justifyContent: "center",
    paddingVertical: 16,
    gap: 16,
  },
  warningBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: BKLIT_RADIUS.control,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
  },
  warningText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: "500",
  },
  qrCard: {
    alignItems: "center",
    gap: 14,
    paddingVertical: 26,
  },
  quietZone: {
    backgroundColor: "#ffffff",
    padding: 12,
    borderRadius: BKLIT_RADIUS.card - 4,
    borderCurve: "continuous",
  },
  hostLabel: {
    fontFamily: MONO_FONT,
    fontSize: 14,
    fontWeight: "700",
  },
  steps: {
    fontSize: 13,
    lineHeight: 18,
    textAlign: "center",
    paddingHorizontal: 8,
  },
  bottomBar: {
    paddingTop: 8,
  },
});
