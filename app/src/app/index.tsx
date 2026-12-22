import { Redirect } from "expo-router";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { useSession } from "@/lib/session/provider";
import { useAppTheme } from "@/lib/theme/provider";

export default function IndexGate() {
  const { status } = useSession();
  const { colors } = useAppTheme();

  if (status === "hydrating") {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <ActivityIndicator color={colors.muted} />
      </View>
    );
  }

  if (status === "connected") {
    return <Redirect href="/(tabs)/links" />;
  }

  return <Redirect href="/(auth)/connect" />;
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
