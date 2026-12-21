import { Redirect } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";
import { useI18n } from "@/lib/i18n/provider";
import { useAppTheme } from "@/lib/theme/provider";
import { useSession } from "@/lib/session/provider";

export default function TabsLayout() {
  const { status } = useSession();
  const { colors } = useAppTheme();
  const { t } = useI18n();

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
        <NativeTabs.Trigger.Label>{t("tabs.links")}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          md="link"
          sf={{ default: "link", selected: "link" }}
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="analytics">
        <NativeTabs.Trigger.Label>{t("tabs.analytics")}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          md="show_chart"
          sf={{
            default: "chart.line.uptrend.xyaxis",
            selected: "chart.line.uptrend.xyaxis",
          }}
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="settings">
        <NativeTabs.Trigger.Label>{t("tabs.settings")}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          md="settings"
          sf={{ default: "gearshape", selected: "gearshape.fill" }}
        />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
