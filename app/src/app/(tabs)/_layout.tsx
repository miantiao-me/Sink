import { Redirect } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";
import { useAppTheme } from "@/lib/theme/provider";
import { useSession } from "@/lib/session/provider";

export default function TabsLayout() {
  const { status } = useSession();
  const { colors } = useAppTheme();

  if (status === "disconnected") {
    return <Redirect href="/(auth)/connect" />;
  }

  return (
    <NativeTabs
      backgroundColor={colors.card}
      indicatorColor={colors.surfaceMuted}
      labelStyle={{
        default: { color: colors.muted },
        selected: { color: colors.fg },
      }}
      minimizeBehavior="onScrollDown"
      sidebarAdaptable
      tintColor={colors.fg}
    >
      <NativeTabs.Trigger name="links">
        <NativeTabs.Trigger.Label>Links</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          md="link"
          sf={{ default: "link", selected: "link" }}
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="analytics">
        <NativeTabs.Trigger.Label>Analytics</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          md="show_chart"
          sf={{
            default: "chart.line.uptrend.xyaxis",
            selected: "chart.line.uptrend.xyaxis",
          }}
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="settings">
        <NativeTabs.Trigger.Label>Settings</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          md="settings"
          sf={{ default: "gearshape", selected: "gearshape.fill" }}
        />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
