import * as Haptics from "expo-haptics";
import { Check, Plus, Server } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ActionRow, BottomSheet, Hairline, MONO_FONT } from "@/components/ui";
import { useI18n } from "@/lib/i18n/provider";
import { useSession } from "@/lib/session/provider";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_SPACING } from "@/lib/theme/tokens";

interface InstanceSwitcherSheetProps {
  visible: boolean;
  onClose: () => void;
  onAddInstance: () => void;
}

export function InstanceSwitcherSheet({
  visible,
  onClose,
  onAddInstance,
}: InstanceSwitcherSheetProps) {
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const { instances, activeInstance, switchInstance } = useSession();

  return (
    <BottomSheet
      onClose={onClose}
      subtitle={t("connect.switcher_subtitle")}
      title={t("connect.switcher_title")}
      visible={visible}
    >
      {instances.map((inst) => {
        const isActive = inst.id === activeInstance?.id;
        return (
          <View key={inst.id}>
            <Pressable
              onPress={async () => {
                Haptics.selectionAsync().catch(() => {});
                onClose();
                if (!isActive) {
                  await switchInstance(inst.id);
                }
              }}
              style={({ pressed }) => [
                styles.row,
                {
                  backgroundColor: pressed
                    ? colors.surfacePressed
                    : "transparent",
                },
              ]}
            >
              <View
                style={[
                  styles.iconBox,
                  { backgroundColor: colors.surfaceMuted },
                ]}
              >
                <Server color={colors.fg} size={15} strokeWidth={2} />
              </View>
              <View style={styles.textCol}>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.host,
                    { color: colors.fg, fontWeight: isActive ? "700" : "500" },
                  ]}
                >
                  {inst.serverDisplay}
                </Text>
                {inst.name || inst.verifiedUser ? (
                  <Text
                    numberOfLines={1}
                    style={[styles.meta, { color: colors.muted }]}
                  >
                    {[inst.name, inst.verifiedUser].filter(Boolean).join(" · ")}
                  </Text>
                ) : null}
              </View>
              {isActive ? (
                <Check color={colors.fg} size={17} strokeWidth={2.4} />
              ) : null}
            </Pressable>
            <Hairline />
          </View>
        );
      })}

      <ActionRow
        icon={<Plus color={colors.fg} size={16} strokeWidth={2.2} />}
        onPress={() => {
          onClose();
          onAddInstance();
        }}
        title={t("settings.add_instance")}
      />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingVertical: 13,
    minHeight: 54,
  },
  iconBox: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  textCol: { flex: 1, gap: 2 },
  host: {
    fontFamily: MONO_FONT,
    fontSize: 14,
  },
  meta: {
    fontSize: 12,
  },
});
