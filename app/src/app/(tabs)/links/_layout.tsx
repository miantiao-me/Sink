import { Stack } from "expo-router";
import { useMemo } from "react";
import { useAppTheme } from "@/lib/theme/provider";
import { buildNativeStackScreenOptions } from "@/lib/theme/stack-options";

export default function LinksStackLayout() {
  const { colors } = useAppTheme();
  const screenOptions = useMemo(
    () => buildNativeStackScreenOptions(colors),
    [colors]
  );
  return (
    <Stack screenOptions={screenOptions}>
      <Stack.Screen name="index" />
      <Stack.Screen name="[id]" />
    </Stack>
  );
}
