import Constants from "expo-constants";
import * as Haptics from "expo-haptics";
import { router, Stack } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import {
  ArrowUpRight,
  Check,
  Code2,
  Compass,
  Info,
  LogOut,
  MessageSquare,
  Plus,
  QrCode,
  Server,
  Shield,
  Trash2,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Area, AreaChart } from "@/components/charts";
import { PairDeviceQRModal } from "@/components/session/pair-device-qr-modal";
import {
  ActionRow,
  BklitCard,
  Hairline,
  MONO_FONT,
  SectionLabel,
  SlidingSegmentedControl,
  useToast,
  type SegmentOption,
} from "@/components/ui";
import type { SavedInstance } from "@/lib/api/types";
import { useSession } from "@/lib/session/provider";
import { useAdaptiveLayout } from "@/lib/theme/layout";
import { useAppTheme } from "@/lib/theme/provider";
import {
  BKLIT_PALETTES,
  BKLIT_RADIUS,
  BKLIT_SPACING,
  type AppearanceMode,
} from "@/lib/theme/tokens";

const APPEARANCE_OPTIONS: readonly SegmentOption<AppearanceMode>[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

const PALETTE_ROWS = [
  BKLIT_PALETTES.slice(0, 3),
  BKLIT_PALETTES.slice(3, 6),
] as const;

const PREVIEW_POINTS = [
  { date: new Date(2026, 0, 1), visits: 18, visitors: 11 },
  { date: new Date(2026, 0, 2), visits: 34, visitors: 22 },
  { date: new Date(2026, 0, 3), visits: 28, visitors: 19 },
  { date: new Date(2026, 0, 4), visits: 52, visitors: 35 },
  { date: new Date(2026, 0, 5), visits: 44, visitors: 30 },
  { date: new Date(2026, 0, 6), visits: 68, visitors: 47 },
  { date: new Date(2026, 0, 7), visits: 61, visitors: 42 },
];

export default function SettingsScreen() {
  const {
    colors,
    chartTheme,
    appearance,
    scheme,
    paletteId,
    setAppearance,
    setPaletteId,
  } = useAppTheme();
  const { instances, activeInstance, switchInstance, removeInstance } =
    useSession();
  const layout = useAdaptiveLayout();
  const toast = useToast();
  const [pairingInstance, setPairingInstance] = useState<SavedInstance | null>(
    null
  );

  const appVersion = Constants.expoConfig?.version ?? "2.0.0";

  const confirmRemoveInstance = (inst: SavedInstance) => {
    const isLast = instances.length <= 1;
    Alert.alert(
      isLast ? "Disconnect" : "Remove Instance",
      isLast
        ? `Remove ${inst.serverDisplay} from this device? Your links on the server stay untouched.`
        : `Remove ${inst.serverDisplay} from your saved instances?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: isLast ? "Disconnect" : "Remove",
          style: "destructive",
          onPress: async () => {
            await removeInstance(inst.id);
            if (isLast) {
              router.replace("/(auth)/connect");
            } else {
              toast.show(`Removed ${inst.serverDisplay}`);
            }
          },
        },
      ]
    );
  };

  const activePaletteName = useMemo(
    () => BKLIT_PALETTES.find((p) => p.id === paletteId)?.name ?? "Primary",
    [paletteId]
  );

  const instancesSection = (
    <View>
      <SectionLabel>Instances</SectionLabel>
      <BklitCard>
        {instances.map((inst) => {
          const isActive = inst.id === activeInstance?.id;
          const subParts = [
            inst.name,
            inst.verifiedUser ? `Signed in as ${inst.verifiedUser}` : null,
          ].filter(Boolean);

          return (
            <View key={inst.id}>
              <Pressable
                onPress={async () => {
                  if (isActive) return;
                  Haptics.selectionAsync().catch(() => {});
                  await switchInstance(inst.id);
                  toast.show(`Switched to ${inst.serverDisplay}`);
                }}
                style={({ pressed }) => [
                  styles.instanceRow,
                  {
                    backgroundColor: pressed
                      ? colors.surfacePressed
                      : "transparent",
                  },
                ]}
              >
                <View
                  style={[
                    styles.instIcon,
                    { backgroundColor: colors.surfaceMuted },
                  ]}
                >
                  <Server color={colors.fg} size={15} strokeWidth={2} />
                </View>

                <View style={styles.instBody}>
                  <View style={styles.instTitleRow}>
                    <View
                      style={[
                        styles.statusDot,
                        {
                          backgroundColor: isActive
                            ? colors.positive
                            : colors.subtle,
                        },
                      ]}
                    />
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.instHost,
                        {
                          color: colors.fg,
                          fontWeight: isActive ? "700" : "500",
                        },
                      ]}
                    >
                      {inst.serverDisplay}
                    </Text>
                    {inst.isAdmin ? (
                      <View
                        style={[
                          styles.adminChip,
                          { backgroundColor: colors.surfaceMuted },
                        ]}
                      >
                        <Shield
                          color={colors.muted}
                          size={10}
                          strokeWidth={2.2}
                        />
                        <Text
                          style={[styles.adminText, { color: colors.muted }]}
                        >
                          Admin
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  {subParts.length > 0 ? (
                    <Text
                      numberOfLines={1}
                      style={[styles.instMeta, { color: colors.muted }]}
                    >
                      {subParts.join(" · ")}
                    </Text>
                  ) : null}
                </View>

                <View style={styles.instActions}>
                  <Pressable
                    accessibilityLabel={`Pair another device with ${inst.serverDisplay}`}
                    hitSlop={6}
                    onPress={(e) => {
                      e.stopPropagation();
                      Haptics.impactAsync(
                        Haptics.ImpactFeedbackStyle.Light
                      ).catch(() => {});
                      setPairingInstance(inst);
                    }}
                    style={({ pressed }) => [
                      styles.instActionBtn,
                      {
                        backgroundColor: pressed
                          ? colors.surfaceMuted
                          : "transparent",
                      },
                    ]}
                  >
                    <QrCode color={colors.muted} size={16} strokeWidth={2} />
                  </Pressable>

                  <Pressable
                    accessibilityLabel={
                      instances.length === 1
                        ? `Disconnect ${inst.serverDisplay}`
                        : `Remove ${inst.serverDisplay}`
                    }
                    hitSlop={6}
                    onPress={(e) => {
                      e.stopPropagation();
                      confirmRemoveInstance(inst);
                    }}
                    style={({ pressed }) => [
                      styles.instActionBtn,
                      {
                        backgroundColor: pressed
                          ? colors.negativeBg
                          : "transparent",
                      },
                    ]}
                  >
                    {instances.length === 1 ? (
                      <LogOut
                        color={colors.negative}
                        size={16}
                        strokeWidth={2}
                      />
                    ) : (
                      <Trash2 color={colors.muted} size={16} strokeWidth={2} />
                    )}
                  </Pressable>
                </View>
              </Pressable>
              <Hairline />
            </View>
          );
        })}

        <ActionRow
          icon={<Plus color={colors.fg} size={15} strokeWidth={2.2} />}
          onPress={() => router.push("/add-instance")}
          showChevron
          title="Add Instance"
        />
      </BklitCard>
    </View>
  );

  const appearanceSection = (
    <View>
      <SectionLabel>Appearance</SectionLabel>
      <BklitCard>
        <View style={styles.appearanceBlock}>
          <Text style={[styles.blockTitle, { color: colors.fg }]}>Theme</Text>
          <SlidingSegmentedControl
            onChange={setAppearance}
            options={APPEARANCE_OPTIONS}
            size="sm"
            value={appearance}
          />
        </View>

        <Hairline insetLeft={0} />

        <View style={styles.paletteSection}>
          <View style={styles.paletteHeader}>
            <Text style={[styles.blockTitle, { color: colors.fg }]}>
              Chart Palette
            </Text>
            <Text style={[styles.paletteActiveName, { color: colors.muted }]}>
              {activePaletteName}
            </Text>
          </View>

          <View
            pointerEvents="none"
            style={[
              styles.previewCanvasWrap,
              {
                backgroundColor: colors.surfaceMuted,
                borderColor: colors.border,
              },
            ]}
          >
            <AreaChart
              data={PREVIEW_POINTS}
              height={72}
              margin={{ top: 10, right: 6, bottom: 6, left: 6 }}
              theme={chartTheme}
            >
              <Area dataKey="visits" fillOpacity={0.18} strokeWidth={2} />
              <Area dataKey="visitors" fillOpacity={0.08} strokeWidth={1.5} />
            </AreaChart>
          </View>

          <View style={styles.paletteGrid}>
            {PALETTE_ROWS.map((row, rowIdx) => (
              <View key={rowIdx} style={styles.paletteRow}>
                {row.map((palette) => {
                  const active = palette.id === paletteId;
                  const swatches =
                    scheme === "dark" ? palette.dark : palette.light;
                  return (
                    <Pressable
                      key={palette.id}
                      onPress={() => {
                        Haptics.selectionAsync().catch(() => {});
                        setPaletteId(palette.id);
                      }}
                      style={({ pressed }) => [
                        styles.paletteTile,
                        {
                          backgroundColor: active
                            ? colors.surfaceMuted
                            : "transparent",
                          borderColor: active ? colors.fg : colors.border,
                          opacity: pressed ? 0.72 : 1,
                        },
                      ]}
                    >
                      <View style={styles.tileTop}>
                        <View style={styles.swatches}>
                          {swatches.slice(0, 3).map((hex, i) => (
                            <View
                              key={`${palette.id}-${i}`}
                              style={[
                                styles.swatchDot,
                                {
                                  backgroundColor: hex,
                                  borderColor: colors.border,
                                },
                              ]}
                            />
                          ))}
                        </View>
                        {active ? (
                          <Check
                            color={colors.fg}
                            size={13}
                            strokeWidth={2.5}
                          />
                        ) : null}
                      </View>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.paletteName,
                          {
                            color: colors.fg,
                            fontWeight: active ? "600" : "500",
                          },
                        ]}
                      >
                        {palette.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
        </View>
      </BklitCard>
    </View>
  );

  const aboutSection = (
    <View>
      <SectionLabel>About</SectionLabel>
      <BklitCard>
        <ActionRow
          icon={<Info color={colors.fg} size={15} strokeWidth={2} />}
          title="Version"
          trailing={
            <Text style={[styles.versionText, { color: colors.muted }]}>
              {appVersion}
            </Text>
          }
        />
        <Hairline />
        <ActionRow
          icon={<Compass color={colors.fg} size={15} strokeWidth={2} />}
          onPress={() => WebBrowser.openBrowserAsync("https://sink.cool")}
          title="Sink Website"
          trailing={
            <ArrowUpRight color={colors.subtle} size={15} strokeWidth={2} />
          }
        />
        <Hairline />
        <ActionRow
          icon={<Code2 color={colors.fg} size={15} strokeWidth={2} />}
          onPress={() =>
            WebBrowser.openBrowserAsync("https://github.com/miantiao-me/Sink")
          }
          title="Sink on GitHub"
          trailing={
            <ArrowUpRight color={colors.subtle} size={15} strokeWidth={2} />
          }
        />
        <Hairline />
        <ActionRow
          icon={<MessageSquare color={colors.fg} size={15} strokeWidth={2} />}
          onPress={() =>
            WebBrowser.openBrowserAsync(
              "https://github.com/miantiao-me/Sink/issues"
            )
          }
          title="Report an Issue"
          trailing={
            <ArrowUpRight color={colors.subtle} size={15} strokeWidth={2} />
          }
        />
      </BklitCard>
    </View>
  );

  return (
    <>
      <Stack.Title large>Settings</Stack.Title>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingLeft: layout.paddingLeft,
            paddingRight: layout.paddingRight,
          },
        ]}
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
        style={{ backgroundColor: colors.bg }}
      >
        {layout.isRegularWidth ? (
          <View style={[styles.twoColGrid, { gap: layout.foldGap }]}>
            <View style={styles.gridCol}>
              {instancesSection}
              {aboutSection}
            </View>
            <View style={styles.gridCol}>{appearanceSection}</View>
          </View>
        ) : (
          <>
            {instancesSection}
            {appearanceSection}
            {aboutSection}
          </>
        )}
      </ScrollView>

      <PairDeviceQRModal
        instance={pairingInstance}
        onClose={() => setPairingInstance(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingTop: 10,
    paddingBottom: 40,
    gap: 20,
  },
  twoColGrid: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  gridCol: {
    flex: 1,
    gap: 20,
  },
  instanceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingLeft: BKLIT_SPACING.cardPad,
    paddingRight: 8,
    paddingVertical: 12,
    minHeight: 58,
  },
  instIcon: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  instBody: {
    flex: 1,
    gap: 3,
  },
  instTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  instHost: {
    fontFamily: MONO_FONT,
    fontSize: 14,
    flexShrink: 1,
  },
  adminChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  adminText: {
    fontSize: 10,
    fontWeight: "600",
  },
  instMeta: {
    fontSize: 12,
  },
  instActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  instActionBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  appearanceBlock: {
    padding: BKLIT_SPACING.cardPad,
    gap: 10,
  },
  paletteSection: {
    padding: BKLIT_SPACING.cardPad,
    gap: 12,
  },
  paletteHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  blockTitle: {
    fontSize: 15,
    fontWeight: "600",
    letterSpacing: -0.1,
  },
  paletteActiveName: {
    fontSize: 13,
    fontWeight: "500",
  },
  previewCanvasWrap: {
    borderRadius: BKLIT_RADIUS.control,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  paletteGrid: {
    gap: 8,
  },
  paletteRow: {
    flexDirection: "row",
    gap: 8,
  },
  paletteTile: {
    flex: 1,
    minHeight: 58,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: BKLIT_RADIUS.control,
    borderCurve: "continuous",
    borderWidth: 1,
    justifyContent: "space-between",
    gap: 8,
  },
  tileTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  swatches: {
    flexDirection: "row",
    gap: 4,
  },
  swatchDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  paletteName: {
    fontSize: 12,
    letterSpacing: -0.1,
  },
  versionText: {
    fontSize: 14,
    fontVariant: ["tabular-nums"],
  },
});
