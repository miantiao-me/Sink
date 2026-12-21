import DateTimePicker, {
  type DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Clock,
  Globe,
  ImagePlus,
  Lock,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from "lucide-react-native";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  BklitCard,
  Hairline,
  MONO_FONT,
  SectionLabel,
  ToggleRow,
} from "@/components/ui";
import type { GeoRedirectEntry, LinkEditorFields } from "@/lib/api/payload";
import {
  countryFlag,
  formatDetailTimestamp,
  formatRowDate,
  resolveAssetURL,
} from "@/lib/formatters";
import type { EditorBusyTask } from "@/lib/links/use-link-editor";
import { useSession } from "@/lib/session/provider";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_RADIUS, BKLIT_SPACING } from "@/lib/theme/tokens";

export type AdvancedGroup =
  | "expiration"
  | "password"
  | "og"
  | "redirects"
  | "behavior";

interface AdvancedFieldsProps {
  fields: LinkEditorFields;
  isEditing: boolean;
  hadStoredPassword?: boolean;
  busy: EditorBusyTask;
  forceOpenGroup?: AdvancedGroup | null;
  onChange: (patch: Partial<LinkEditorFields>) => void;
  onSuggestAiOg: () => void;
  onUploadImage: () => void;
  onUploadFavicon: () => void;
}

const EXPIRATION_PRESETS: readonly { label: string; hours: number }[] = [
  { label: "24h", hours: 24 },
  { label: "7d", hours: 24 * 7 },
  { label: "30d", hours: 24 * 30 },
  { label: "1y", hours: 24 * 365 },
];

export function AdvancedFields({
  fields,
  isEditing,
  hadStoredPassword = false,
  busy,
  forceOpenGroup,
  onChange,
  onSuggestAiOg,
  onUploadImage,
  onUploadFavicon,
}: AdvancedFieldsProps) {
  const { colors, isDark, chartTheme } = useAppTheme();
  const {
    serverURL,
    isAdmin,
    disableOg: defaultDisableOg,
    redirectWithQuery: defaultRedirectWithQuery,
    instanceConfig,
  } = useSession();

  const [openGroups, setOpenGroups] = useState<Set<AdvancedGroup>>(
    () => new Set()
  );
  const [mountNow] = useState(() => new Date());

  useEffect(() => {
    if (!forceOpenGroup) return;
    setOpenGroups((prev) => {
      if (prev.has(forceOpenGroup)) return prev;
      const next = new Set(prev);
      next.add(forceOpenGroup);
      return next;
    });
  }, [forceOpenGroup]);
  const [androidPickerMode, setAndroidPickerMode] = useState<
    "date" | "time" | null
  >(null);

  const toggleGroup = (group: AdvancedGroup) => {
    Haptics.selectionAsync().catch(() => {});
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(group)) next.delete(group);
      else next.add(group);
      return next;
    });
  };

  const handleDateChange = (
    event: DateTimePickerEvent,
    selectedDate?: Date
  ) => {
    if (Platform.OS === "android") {
      setAndroidPickerMode(null);
      if (event.type !== "set" || !selectedDate) return;
      onChange({ expirationDate: selectedDate });
      return;
    }
    if (selectedDate) onChange({ expirationDate: selectedDate });
  };

  const updateGeoEntry = (
    index: number,
    patch: Partial<GeoRedirectEntry>
  ) => {
    const next = fields.geoEntries.map((item, idx) =>
      idx === index ? { ...item, ...patch } : item
    );
    onChange({ geoEntries: next });
  };

  const removeGeoEntry = (index: number) => {
    onChange({
      geoEntries: fields.geoEntries.filter((_, idx) => idx !== index),
    });
  };

  const addGeoEntry = () => {
    onChange({
      geoEntries: [...fields.geoEntries, { country: "", url: "" }],
    });
  };

  // Compute live compact summaries so collapsed rows remain immediately scannable.
  const expSec = Math.floor(fields.expirationDate.getTime() / 1000);
  const mountNowSec = Math.floor(mountNow.getTime() / 1000);
  const isExpirationPast = fields.hasExpiration && expSec <= mountNowSec;
  const expirationSummary = fields.hasExpiration
    ? isExpirationPast
      ? "Expired"
      : formatRowDate(expSec)
    : "Never";
  const passwordSummary = fields.hasPassword
    ? fields.passwordInput.trim().length > 0
      ? isEditing && hadStoredPassword
        ? "Updated"
        : "Protected"
      : isEditing && hadStoredPassword
        ? "Protected"
        : "Required"
    : "Off";
  const ogParts = [
    fields.title.trim() ? "Title" : null,
    fields.image.trim() ? "Image" : null,
    fields.favicon.trim() ? "Icon" : null,
  ].filter(Boolean);
  const ogSummary =
    ogParts.length > 0
      ? ogParts.join(" · ")
      : fields.description.trim()
        ? "Custom"
        : "Auto";

  const redirectCount =
    (fields.apple.trim() ? 1 : 0) +
    (fields.google.trim() ? 1 : 0) +
    fields.geoEntries.filter((g) => g.country.trim() || g.url.trim()).length;
  const redirectSummary =
    redirectCount > 0
      ? `${redirectCount} ${redirectCount === 1 ? "rule" : "rules"}`
      : "None";

  // Show Proxy toggle only for admins when enabled on the instance (or already set on the link).
  const showProxyToggle =
    isAdmin &&
    (fields.proxy || (instanceConfig ? instanceConfig.linkProxyEnabled : true));

  const behaviorCount = [
    fields.redirectWithQuery !== defaultRedirectWithQuery,
    fields.cloaking,
    fields.disableOg !== defaultDisableOg,
    fields.proxy,
    fields.unsafe,
  ].filter(Boolean).length;
  const behaviorSummary =
    behaviorCount > 0 ? `${behaviorCount} custom` : "Default";

  const resolvedOgImage = resolveAssetURL(serverURL, fields.image);
  const resolvedFavicon = resolveAssetURL(serverURL, fields.favicon);

  const minDateProp = useMemo(
    () => (isExpirationPast ? undefined : mountNow),
    [isExpirationPast, mountNow]
  );

  return (
    <View>
      <SectionLabel>Options</SectionLabel>
      <BklitCard>
        <AccordionHeader
          active={fields.hasExpiration}
          danger={isExpirationPast}
          icon={<Clock color={colors.fg} size={15} strokeWidth={2} />}
          onToggle={() => toggleGroup("expiration")}
          open={openGroups.has("expiration")}
          summary={expirationSummary}
          title="Expiration"
        />
        {openGroups.has("expiration") ? (
          <View style={styles.groupBody}>
            <ToggleRow
              onValueChange={(v) => {
                if (v && expSec <= Math.floor(Date.now() / 1000)) {
                  onChange({
                    hasExpiration: true,
                    expirationDate: new Date(Date.now() + 7 * 86_400_000),
                  });
                } else {
                  onChange({ hasExpiration: v });
                }
              }}
              title="Expire automatically"
              value={fields.hasExpiration}
            />
            {fields.hasExpiration ? (
              <>
                {isExpirationPast ? (
                  <View
                    style={[
                      styles.expiredNotice,
                      {
                        backgroundColor: colors.warningBg,
                        borderColor: colors.warning,
                      },
                    ]}
                  >
                    <AlertTriangle
                      color={colors.warning}
                      size={14}
                      strokeWidth={2.2}
                    />
                    <Text
                      style={[styles.expiredNoticeText, { color: colors.fg }]}
                    >
                      This link has expired. Pick a future date or turn off
                      expiration to save edits.
                    </Text>
                  </View>
                ) : null}
                <View style={styles.presetRow}>
                  {EXPIRATION_PRESETS.map((preset) => (
                    <Pressable
                      key={preset.label}
                      onPress={() => {
                        Haptics.selectionAsync().catch(() => {});
                        onChange({
                          expirationDate: new Date(
                            Date.now() + preset.hours * 3600_000
                          ),
                        });
                      }}
                      style={[
                        styles.presetChip,
                        {
                          backgroundColor: colors.surfaceMuted,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[styles.presetText, { color: colors.fg }]}
                      >
                        +{preset.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <Hairline />
                {Platform.OS === "ios" ? (
                  <View style={styles.iosDateRow}>
                    <Text style={[styles.subLabel, { color: colors.fg }]}>
                      Expires
                    </Text>
                    <DateTimePicker
                      display="compact"
                      minimumDate={minDateProp}
                      mode="datetime"
                      onChange={handleDateChange}
                      themeVariant={isDark ? "dark" : "light"}
                      value={fields.expirationDate}
                    />
                  </View>
                ) : (
                  <View style={styles.androidDateRow}>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.subValue,
                        {
                          color: isExpirationPast
                            ? colors.negative
                            : colors.muted,
                        },
                      ]}
                    >
                      {formatDetailTimestamp(expSec)}
                    </Text>
                    <View style={styles.androidDateBtns}>
                      {(["date", "time"] as const).map((mode) => (
                        <Pressable
                          key={mode}
                          onPress={() => setAndroidPickerMode(mode)}
                          style={[
                            styles.datePill,
                            {
                              backgroundColor: colors.surfaceMuted,
                              borderColor: colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={[styles.datePillText, { color: colors.fg }]}
                          >
                            {mode === "date" ? "Date" : "Time"}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                    {androidPickerMode ? (
                      <DateTimePicker
                        minimumDate={
                          androidPickerMode === "date" ? minDateProp : undefined
                        }
                        mode={androidPickerMode}
                        onChange={handleDateChange}
                        value={fields.expirationDate}
                      />
                    ) : null}
                  </View>
                )}
              </>
            ) : null}
          </View>
        ) : null}

        <Hairline />
        <AccordionHeader
          active={fields.hasPassword}
          icon={<Lock color={colors.fg} size={15} strokeWidth={2} />}
          onToggle={() => toggleGroup("password")}
          open={openGroups.has("password")}
          summary={passwordSummary}
          title="Password"
        />
        {openGroups.has("password") ? (
          <View style={styles.groupBody}>
            <ToggleRow
              onValueChange={(v) =>
                onChange(
                  v ? { hasPassword: true } : { hasPassword: false, passwordInput: "" }
                )
              }
              title="Require password"
              value={fields.hasPassword}
            />
            {fields.hasPassword ? (
              <>
                <Hairline />
                <View style={styles.stackedInput}>
                  <Text style={[styles.subFieldLabel, { color: colors.muted }]}>
                    Password
                  </Text>
                  <TextInput
                    autoCapitalize="none"
                    autoComplete="off"
                    autoCorrect={false}
                    maxLength={128}
                    onChangeText={(t) => onChange({ passwordInput: t })}
                    placeholder={
                      isEditing && hadStoredPassword
                        ? "Leave empty to keep current password"
                        : "Enter visitor password"
                    }
                    placeholderTextColor={colors.subtle}
                    secureTextEntry
                    style={[styles.input, { color: colors.fg }]}
                    textContentType="none"
                    value={fields.passwordInput}
                  />
                </View>
              </>
            ) : null}
          </View>
        ) : null}

        <Hairline />
        <AccordionHeader
          active={ogSummary !== "Auto"}
          icon={<Sparkles color={colors.fg} size={15} strokeWidth={2} />}
          onToggle={() => toggleGroup("og")}
          open={openGroups.has("og")}
          summary={ogSummary}
          title="OpenGraph & Media"
        />
        {openGroups.has("og") ? (
          <View style={styles.groupBody}>
            <View style={styles.ogToolbar}>
              <Pressable
                disabled={busy !== "idle"}
                onPress={onSuggestAiOg}
                style={({ pressed }) => [
                  styles.toolPill,
                  {
                    backgroundColor: colors.surfaceMuted,
                    borderColor: colors.border,
                    opacity: busy !== "idle" ? 0.5 : pressed ? 0.72 : 1,
                  },
                ]}
              >
                {busy === "aiOg" ? (
                  <ActivityIndicator
                    color={chartTheme.linePrimary}
                    size="small"
                  />
                ) : (
                  <Sparkles
                    color={chartTheme.linePrimary}
                    size={14}
                    strokeWidth={2}
                  />
                )}
                <Text style={[styles.toolPillText, { color: colors.fg }]}>
                  AI Generate Meta
                </Text>
              </Pressable>
            </View>

            <View style={styles.stackedInput}>
              <Text style={[styles.subFieldLabel, { color: colors.muted }]}>
                Title
              </Text>
              <TextInput
                onChangeText={(t) => onChange({ title: t })}
                placeholder="Custom social preview title"
                placeholderTextColor={colors.subtle}
                style={[styles.input, { color: colors.fg }]}
                value={fields.title}
              />
            </View>
            <Hairline />

            <View style={styles.stackedInput}>
              <Text style={[styles.subFieldLabel, { color: colors.muted }]}>
                Description
              </Text>
              <TextInput
                multiline
                onChangeText={(t) => onChange({ description: t })}
                placeholder="Short description for link cards"
                placeholderTextColor={colors.subtle}
                style={[styles.input, styles.multiline, { color: colors.fg }]}
                value={fields.description}
              />
            </View>
            <Hairline />

            <View style={styles.stackedInput}>
              <View style={styles.labelWithAction}>
                <Text style={[styles.subFieldLabel, { color: colors.muted }]}>
                  Cover Image
                </Text>
                <Pressable
                  disabled={busy !== "idle"}
                  hitSlop={6}
                  onPress={onUploadImage}
                  style={({ pressed }) => [
                    styles.uploadBtn,
                    {
                      backgroundColor: colors.surfaceMuted,
                      opacity: busy !== "idle" ? 0.5 : pressed ? 0.7 : 1,
                    },
                  ]}
                >
                  {busy === "uploadImage" ? (
                    <ActivityIndicator color={colors.fg} size="small" />
                  ) : (
                    <>
                      <ImagePlus color={colors.fg} size={13} strokeWidth={2} />
                      <Text style={[styles.uploadLabel, { color: colors.fg }]}>
                        Upload
                      </Text>
                    </>
                  )}
                </Pressable>
              </View>
              <TextInput
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                onChangeText={(t) => onChange({ image: t })}
                placeholder="https://example.com/og.png"
                placeholderTextColor={colors.subtle}
                style={[styles.input, styles.mono, { color: colors.fg }]}
                value={fields.image}
              />
              {resolvedOgImage ? (
                <Image
                  contentFit="cover"
                  source={{ uri: resolvedOgImage }}
                  style={[
                    styles.ogThumb,
                    {
                      backgroundColor: colors.surfaceMuted,
                      borderColor: colors.border,
                    },
                  ]}
                />
              ) : null}
            </View>
            <Hairline />

            <View style={styles.stackedInput}>
              <View style={styles.labelWithAction}>
                <Text style={[styles.subFieldLabel, { color: colors.muted }]}>
                  Custom Favicon
                </Text>
                <Pressable
                  disabled={busy !== "idle"}
                  hitSlop={6}
                  onPress={onUploadFavicon}
                  style={({ pressed }) => [
                    styles.uploadBtn,
                    {
                      backgroundColor: colors.surfaceMuted,
                      opacity: busy !== "idle" ? 0.5 : pressed ? 0.7 : 1,
                    },
                  ]}
                >
                  {busy === "uploadFavicon" ? (
                    <ActivityIndicator color={colors.fg} size="small" />
                  ) : (
                    <>
                      <ImagePlus color={colors.fg} size={13} strokeWidth={2} />
                      <Text style={[styles.uploadLabel, { color: colors.fg }]}>
                        Upload
                      </Text>
                    </>
                  )}
                </Pressable>
              </View>
              <View style={styles.faviconInputRow}>
                {resolvedFavicon ? (
                  <Image
                    contentFit="contain"
                    source={{ uri: resolvedFavicon }}
                    style={[
                      styles.faviconThumb,
                      {
                        backgroundColor: colors.surfaceMuted,
                        borderColor: colors.border,
                      },
                    ]}
                  />
                ) : null}
                <TextInput
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  onChangeText={(t) => onChange({ favicon: t })}
                  placeholder="https://example.com/icon.png"
                  placeholderTextColor={colors.subtle}
                  style={[
                    styles.input,
                    styles.mono,
                    styles.flex1,
                    { color: colors.fg },
                  ]}
                  value={fields.favicon}
                />
              </View>
            </View>
          </View>
        ) : null}

        <Hairline />
        <AccordionHeader
          active={redirectCount > 0}
          icon={<Globe color={colors.fg} size={15} strokeWidth={2} />}
          onToggle={() => toggleGroup("redirects")}
          open={openGroups.has("redirects")}
          summary={redirectSummary}
          title="Device & Geo Redirects"
        />
        {openGroups.has("redirects") ? (
          <View style={styles.groupBody}>
            <View style={styles.stackedInput}>
              <Text style={[styles.subFieldLabel, { color: colors.muted }]}>
                App Store (iOS)
              </Text>
              <TextInput
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                onChangeText={(t) => onChange({ apple: t })}
                placeholder="https://apps.apple.com/..."
                placeholderTextColor={colors.subtle}
                style={[styles.input, styles.mono, { color: colors.fg }]}
                value={fields.apple}
              />
            </View>
            <Hairline />
            <View style={styles.stackedInput}>
              <Text style={[styles.subFieldLabel, { color: colors.muted }]}>
                Google Play (Android)
              </Text>
              <TextInput
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                onChangeText={(t) => onChange({ google: t })}
                placeholder="https://play.google.com/..."
                placeholderTextColor={colors.subtle}
                style={[styles.input, styles.mono, { color: colors.fg }]}
                value={fields.google}
              />
            </View>
            <Hairline />

            <View style={styles.geoSection}>
              <View style={styles.labelWithAction}>
                <Text style={[styles.subFieldLabel, { color: colors.muted }]}>
                  Geo Redirects (ISO Country)
                </Text>
                <Pressable
                  hitSlop={6}
                  onPress={addGeoEntry}
                  style={({ pressed }) => [
                    styles.uploadBtn,
                    {
                      backgroundColor: colors.surfaceMuted,
                      opacity: pressed ? 0.72 : 1,
                    },
                  ]}
                >
                  <Plus color={colors.fg} size={13} strokeWidth={2.2} />
                  <Text style={[styles.uploadLabel, { color: colors.fg }]}>
                    Add Rule
                  </Text>
                </Pressable>
              </View>

              {fields.geoEntries.length === 0 ? (
                <Text style={[styles.geoEmpty, { color: colors.subtle }]}>
                  Route visitors from specific countries (e.g. US, JP, DE) to a
                  regional URL.
                </Text>
              ) : (
                fields.geoEntries.map((entry, idx) => (
                  <View key={idx} style={styles.geoRow}>
                    <View
                      style={[
                        styles.geoCodeBox,
                        {
                          backgroundColor: colors.surfaceMuted,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <Text style={styles.geoFlag}>
                        {entry.country.trim().length === 2
                          ? countryFlag(entry.country)
                          : "🌐"}
                      </Text>
                      <TextInput
                        autoCapitalize="characters"
                        autoCorrect={false}
                        maxLength={2}
                        onChangeText={(t) =>
                          updateGeoEntry(idx, {
                            country: t.replace(/[^a-zA-Z]/g, "").toUpperCase(),
                          })
                        }
                        placeholder="US"
                        placeholderTextColor={colors.subtle}
                        style={[styles.geoCodeInput, { color: colors.fg }]}
                        value={entry.country}
                      />
                    </View>
                    <TextInput
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="url"
                      onChangeText={(t) => updateGeoEntry(idx, { url: t })}
                      placeholder="https://regional.example.com"
                      placeholderTextColor={colors.subtle}
                      style={[
                        styles.geoUrlInput,
                        {
                          color: colors.fg,
                          backgroundColor: colors.surfaceMuted,
                          borderColor: colors.border,
                        },
                      ]}
                      value={entry.url}
                    />
                    <Pressable
                      accessibilityLabel="Remove geo rule"
                      hitSlop={8}
                      onPress={() => removeGeoEntry(idx)}
                      style={styles.geoRemoveBtn}
                    >
                      <Trash2
                        color={colors.negative}
                        size={16}
                        strokeWidth={2}
                      />
                    </Pressable>
                  </View>
                ))
              )}
            </View>
          </View>
        ) : null}

        <Hairline />
        <AccordionHeader
          active={behaviorCount > 0}
          icon={
            <SlidersHorizontal color={colors.fg} size={15} strokeWidth={2} />
          }
          onToggle={() => toggleGroup("behavior")}
          open={openGroups.has("behavior")}
          summary={behaviorSummary}
          title="Behavior"
        />
        {openGroups.has("behavior") ? (
          <View style={styles.groupBody}>
            <ToggleRow
              caption={
                fields.redirectWithQuery === defaultRedirectWithQuery
                  ? "Following instance default · Forward incoming query parameters."
                  : "Overriding instance default · Forward incoming query parameters."
              }
              onValueChange={(v) => onChange({ redirectWithQuery: v })}
              title="Redirect with Query"
              value={fields.redirectWithQuery}
            />
            <Hairline />
            <ToggleRow
              caption="Keep the short link in the browser address bar."
              onValueChange={(v) =>
                onChange(v ? { cloaking: true, proxy: false } : { cloaking: false })
              }
              title="Link Cloaking"
              value={fields.cloaking}
            />
            <Hairline />
            <ToggleRow
              caption={
                fields.disableOg === defaultDisableOg
                  ? "Following instance default · Skip OpenGraph rendering for crawlers."
                  : "Overriding instance default · Skip OpenGraph rendering for crawlers."
              }
              onValueChange={(v) => onChange({ disableOg: v })}
              title="Disable OpenGraph"
              value={fields.disableOg}
            />
            {showProxyToggle ? (
              <>
                <Hairline />
                <ToggleRow
                  caption="Reverse-proxy target content through your instance (Admin only)."
                  onValueChange={(v) =>
                    onChange(v ? { proxy: true, cloaking: false } : { proxy: false })
                  }
                  title="Proxy Mode"
                  value={fields.proxy}
                />
              </>
            ) : null}
            <Hairline />
            <ToggleRow
              caption="Show an interstitial warning before redirecting."
              onValueChange={(v) => onChange({ unsafe: v })}
              title="Mark as Unsafe"
              value={fields.unsafe}
            />
          </View>
        ) : null}
      </BklitCard>
    </View>
  );
}

function AccordionHeader({
  icon,
  title,
  summary,
  active,
  danger = false,
  open,
  onToggle,
}: {
  icon: ReactNode;
  title: string;
  summary: string;
  active: boolean;
  danger?: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const { colors, chartTheme } = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      onPress={onToggle}
      style={({ pressed }) => [
        styles.accordionRow,
        { backgroundColor: pressed ? colors.surfacePressed : "transparent" },
      ]}
    >
      <View style={styles.accordionLeft}>
        <View
          style={[styles.iconChip, { backgroundColor: colors.surfaceMuted }]}
        >
          {icon}
        </View>
        <Text style={[styles.accordionTitle, { color: colors.fg }]}>
          {title}
        </Text>
      </View>
      <View style={styles.accordionRight}>
        <Text
          numberOfLines={1}
          style={[
            styles.summary,
            {
              color: danger
                ? colors.negative
                : active
                  ? chartTheme.linePrimary
                  : colors.muted,
            },
          ]}
        >
          {summary}
        </Text>
        {open ? (
          <ChevronDown color={colors.subtle} size={16} strokeWidth={2} />
        ) : (
          <ChevronRight color={colors.subtle} size={16} strokeWidth={2} />
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  accordionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingVertical: 12,
    minHeight: 52,
  },
  accordionLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  },
  iconChip: {
    width: 30,
    height: 30,
    borderRadius: 9,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  accordionTitle: { fontSize: 15, fontWeight: "500" },
  accordionRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    maxWidth: "46%",
  },
  summary: {
    fontSize: 13,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
  },
  groupBody: { paddingBottom: 6 },
  flex1: { flex: 1 },
  expiredNotice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: BKLIT_SPACING.cardPad,
    marginBottom: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: BKLIT_RADIUS.chip,
    borderWidth: StyleSheet.hairlineWidth,
  },
  expiredNoticeText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: "500",
  },
  faviconInputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  faviconThumb: {
    width: 28,
    height: 28,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  presetRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingBottom: 12,
  },
  presetChip: {
    flex: 1,
    minHeight: 34,
    borderRadius: BKLIT_RADIUS.chip,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  presetText: {
    fontSize: 12,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  stackedInput: {
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingVertical: 11,
    gap: 6,
  },
  labelWithAction: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  subFieldLabel: {
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 0.15,
  },
  input: {
    fontSize: 15,
    paddingVertical: 3,
  },
  mono: { fontFamily: MONO_FONT, fontSize: 13 },
  multiline: { minHeight: 52, maxHeight: 110, textAlignVertical: "top" },
  ogToolbar: {
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingTop: 4,
    paddingBottom: 6,
  },
  toolPill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    minHeight: 38,
    borderRadius: BKLIT_RADIUS.control,
    borderWidth: StyleSheet.hairlineWidth,
  },
  toolPillText: {
    fontSize: 13,
    fontWeight: "600",
  },
  uploadBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    minHeight: 28,
    paddingHorizontal: 10,
    borderRadius: BKLIT_RADIUS.pill,
  },
  uploadLabel: {
    fontSize: 12,
    fontWeight: "600",
  },
  ogThumb: {
    width: "100%",
    aspectRatio: 1.91,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 6,
  },
  geoSection: {
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingVertical: 11,
    gap: 10,
  },
  geoEmpty: {
    fontSize: 12,
    lineHeight: 17,
  },
  geoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  geoCodeBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    width: 74,
    height: 40,
    paddingHorizontal: 8,
    borderRadius: BKLIT_RADIUS.chip,
    borderWidth: StyleSheet.hairlineWidth,
  },
  geoFlag: { fontSize: 14 },
  geoCodeInput: {
    flex: 1,
    fontFamily: MONO_FONT,
    fontSize: 13,
    fontWeight: "600",
    paddingVertical: 0,
  },
  geoUrlInput: {
    flex: 1,
    height: 40,
    paddingHorizontal: 10,
    borderRadius: BKLIT_RADIUS.chip,
    borderWidth: StyleSheet.hairlineWidth,
    fontFamily: MONO_FONT,
    fontSize: 12,
  },
  geoRemoveBtn: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  iosDateRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingVertical: 10,
  },
  androidDateRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingVertical: 10,
  },
  androidDateBtns: { flexDirection: "row", gap: 6 },
  datePill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: BKLIT_RADIUS.chip,
    borderWidth: StyleSheet.hairlineWidth,
  },
  datePillText: { fontSize: 12, fontWeight: "600" },
  subLabel: { fontSize: 15, fontWeight: "500" },
  subValue: { fontSize: 13, flex: 1, fontVariant: ["tabular-nums"] },
});
