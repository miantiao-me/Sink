import { router, useLocalSearchParams } from "expo-router";
import { StyleSheet, View } from "react-native";
import { ConnectForm } from "@/components/session/connect-form";
import { useAppTheme } from "@/lib/theme/provider";

export default function ConnectScreen() {
  const { colors } = useAppTheme();
  const { url, token } = useLocalSearchParams<{
    url?: string;
    token?: string;
  }>();

  return (
    <View style={[styles.safe, { backgroundColor: colors.bg }]}>
      <ConnectForm
        initialServer={url}
        initialToken={token}
        mode="initial"
        onConnected={() => router.replace("/(tabs)/links")}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
});
