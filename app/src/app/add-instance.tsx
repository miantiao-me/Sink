import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo } from "react";
import { Platform } from "react-native";
import { ConnectForm } from "@/components/session/connect-form";
import {
  ModalSheetContainer,
  ModalSheetHeader,
  useToast,
} from "@/components/ui";
import { useI18n } from "@/lib/i18n/provider";
import { useSession } from "@/lib/session/provider";

export default function AddInstanceScreen() {
  const { t } = useI18n();
  const toast = useToast();
  const { status, instances } = useSession();
  const { url, token, editId } = useLocalSearchParams<{
    url?: string;
    token?: string;
    editId?: string;
  }>();

  const editingInstance = useMemo(
    () => (editId ? instances.find((item) => item.id === editId) : undefined),
    [editId, instances]
  );

  const isEditing = Boolean(editingInstance);
  const title = isEditing
    ? t("settings.edit_instance")
    : t("settings.add_instance");

  const handleClose = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace(
      status === "connected" ? "/(tabs)/links" : "/(auth)/connect"
    );
  }, [status]);

  const handleConnected = useCallback(() => {
    toast.show(
      isEditing ? t("connect.instance_updated") : t("connect.instance_connected")
    );
    if (status === "connected" && router.canGoBack()) {
      router.back();
      return;
    }
    router.replace("/(tabs)/links");
  }, [isEditing, status, t, toast]);

  return (
    <ModalSheetContainer>
      {Platform.OS === "ios" ? (
        <>
          <Stack.Title>{title}</Stack.Title>
          <Stack.Toolbar placement="left">
            <Stack.Toolbar.Button
              accessibilityLabel={t("common.close")}
              icon="xmark"
              onPress={handleClose}
            >
              {t("common.close")}
            </Stack.Toolbar.Button>
          </Stack.Toolbar>
        </>
      ) : (
        <ModalSheetHeader onClose={handleClose} title={title} />
      )}

      <ConnectForm
        editInstanceId={editingInstance?.id}
        initialCfAccessClientId={editingInstance?.cfAccessClientId}
        initialCfAccessClientSecret={editingInstance?.cfAccessClientSecret}
        initialLabel={editingInstance?.label}
        initialServer={editingInstance?.serverURL ?? url}
        initialToken={editingInstance?.token ?? token}
        mode={isEditing ? "edit" : "add"}
        onConnected={handleConnected}
      />
    </ModalSheetContainer>
  );
}
