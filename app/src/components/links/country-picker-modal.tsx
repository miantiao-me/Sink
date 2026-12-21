import * as Haptics from "expo-haptics";
import { Check, Search } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { BottomSheet, Hairline, MONO_FONT } from "@/components/ui";
import { countryFlag, formatDimensionName } from "@/lib/formatters";
import { useI18n } from "@/lib/i18n/provider";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_RADIUS, BKLIT_SPACING } from "@/lib/theme/tokens";

const ISO_COUNTRY_CODES = [
  "US",
  "CN",
  "GB",
  "JP",
  "DE",
  "FR",
  "CA",
  "AU",
  "SG",
  "HK",
  "TW",
  "KR",
  "IN",
  "BR",
  "NL",
  "ES",
  "IT",
  "SE",
  "CH",
  "PL",
  "MX",
  "ID",
  "VN",
  "TH",
  "MY",
  "PH",
  "NZ",
  "IE",
  "AT",
  "BE",
  "DK",
  "FI",
  "NO",
  "PT",
  "CZ",
  "TR",
  "AE",
  "SA",
  "IL",
  "ZA",
  "AR",
  "CL",
  "CO",
  "PE",
  "UA",
  "RO",
  "GR",
  "HU",
  "EG",
  "NG",
  "PK",
  "BD",
  "RU",
] as const;

interface CountryPickerModalProps {
  visible: boolean;
  selectedCode?: string;
  onSelect: (code: string) => void;
  onClose: () => void;
}

export function CountryPickerModal({
  visible,
  selectedCode,
  onSelect,
  onClose,
}: CountryPickerModalProps) {
  const { colors } = useAppTheme();
  const { locale, t } = useI18n();
  const [query, setQuery] = useState("");

  const entries = useMemo(() => {
    return ISO_COUNTRY_CODES.map((code) => ({
      code,
      flag: countryFlag(code),
      name: formatDimensionName(code, "country"),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (item) =>
        item.code.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q)
    );
  }, [entries, query]);

  const customCode = query
    .trim()
    .replace(/[^a-zA-Z]/g, "")
    .toUpperCase();
  const showCustomOption =
    customCode.length === 2 &&
    !entries.some((item) => item.code === customCode);

  const handlePick = (code: string) => {
    Haptics.selectionAsync().catch(() => {});
    onSelect(code);
    setQuery("");
    onClose();
  };

  return (
    <BottomSheet
      onClose={() => {
        setQuery("");
        onClose();
      }}
      subtitle={t("editor.country_picker_subtitle")}
      title={t("editor.country_picker_title")}
      visible={visible}
    >
      <View style={styles.searchWrap}>
        <View
          style={[
            styles.searchBox,
            {
              backgroundColor: colors.surfaceMuted,
              borderColor: colors.border,
            },
          ]}
        >
          <Search color={colors.muted} size={15} strokeWidth={2} />
          <TextInput
            autoCapitalize="none"
            autoCorrect={false}
            onChangeText={setQuery}
            placeholder={t("editor.country_picker_placeholder")}
            placeholderTextColor={colors.subtle}
            style={[styles.searchInput, { color: colors.fg }]}
            value={query}
          />
        </View>
      </View>

      {showCustomOption ? (
        <View>
          <Pressable
            onPress={() => handlePick(customCode)}
            style={({ pressed }) => [
              styles.row,
              {
                backgroundColor: pressed
                  ? colors.surfacePressed
                  : "transparent",
              },
            ]}
          >
            <Text style={styles.flag}>{countryFlag(customCode)}</Text>
            <Text style={[styles.name, { color: colors.fg }]}>
              {t("editor.country_use_custom", { code: customCode })}
            </Text>
            <Text style={[styles.code, { color: colors.muted }]}>
              {customCode}
            </Text>
          </Pressable>
          <Hairline insetLeft={54} />
        </View>
      ) : null}

      {filtered.map((item, idx) => {
        const selected = selectedCode?.toUpperCase() === item.code;
        return (
          <View key={item.code}>
            <Pressable
              onPress={() => handlePick(item.code)}
              style={({ pressed }) => [
                styles.row,
                {
                  backgroundColor: selected
                    ? colors.surfaceMuted
                    : pressed
                      ? colors.surfacePressed
                      : "transparent",
                },
              ]}
            >
              <Text style={styles.flag}>{item.flag}</Text>
              <Text
                numberOfLines={1}
                style={[
                  styles.name,
                  {
                    color: colors.fg,
                    fontWeight: selected ? "700" : "500",
                  },
                ]}
              >
                {item.name}
              </Text>
              <Text style={[styles.code, { color: colors.muted }]}>
                {item.code}
              </Text>
              {selected ? (
                <Check color={colors.fg} size={16} strokeWidth={2.4} />
              ) : null}
            </Pressable>
            {idx < filtered.length - 1 ? <Hairline insetLeft={54} /> : null}
          </View>
        );
      })}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  searchWrap: {
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingVertical: 10,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    height: 40,
    borderRadius: BKLIT_RADIUS.control,
    borderWidth: StyleSheet.hairlineWidth,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: BKLIT_SPACING.cardPad,
    minHeight: 46,
    paddingVertical: 10,
  },
  flag: {
    fontSize: 18,
    width: 26,
    textAlign: "center",
  },
  name: {
    flex: 1,
    fontSize: 14,
  },
  code: {
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: "600",
  },
});
