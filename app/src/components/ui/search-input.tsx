import { Search, X } from "lucide-react-native";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { useI18n } from "@/lib/i18n/provider";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_RADIUS } from "@/lib/theme/tokens";

interface SearchInputProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
}

export function SearchInput({
  value,
  onChangeText,
  placeholder,
}: SearchInputProps) {
  const { colors } = useAppTheme();
  const { t } = useI18n();
  return (
    <View
      style={[
        styles.box,
        {
          backgroundColor: colors.surfaceMuted,
          borderColor: colors.border,
        },
      ]}
    >
      <Search color={colors.muted} size={16} strokeWidth={2} />
      <TextInput
        autoCapitalize="none"
        autoCorrect={false}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.subtle}
        returnKeyType="search"
        style={[styles.input, { color: colors.fg }]}
        value={value}
      />
      {value.length > 0 ? (
        <Pressable
          accessibilityLabel={t("common.clear_search")}
          hitSlop={8}
          onPress={() => onChangeText("")}
        >
          <X color={colors.muted} size={15} strokeWidth={2} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 40,
    paddingHorizontal: 12,
    borderRadius: BKLIT_RADIUS.control,
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
  },
  input: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 0,
  },
});
