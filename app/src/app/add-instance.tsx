import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback } from "react";
import { Platform } from "react-native";
import { ConnectForm } from "@/components/session/connect-form";
import {
  ModalSheetContainer,
  ModalSheetHeader,
  useToast,
} from "@/components/ui";
import { useSession } from "@/lib/session/provider";

export default function AddInstanceScreen() {
  const toast = useToast();
  const { status } = useSession();
  const { url, token } = useLocalSearchParams<{
    url?: string;
    token?: string;
  }>();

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
    toast.show("Instance connected");
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace("/(tabs)/links");
  }, [toast]);

  return (
    <ModalSheetContainer>
      {Platform.OS === "ios" ? (
        <>
          <Stack.Title>Add Instance</Stack.Title>
          <Stack.Toolbar placement="left">
            <Stack.Toolbar.Button
              accessibilityLabel="Close"
              icon="xmark"
              onPress={handleClose}
            >
              Close
            </Stack.Toolbar.Button>
          </Stack.Toolbar>
        </>
      ) : (
        <ModalSheetHeader onClose={handleClose} title="Add Instance" />
      )}

      <ConnectForm
        initialServer={url}
        initialToken={token}
        mode="add"
        onConnected={handleConnected}
      />
    </ModalSheetContainer>
  );
}
