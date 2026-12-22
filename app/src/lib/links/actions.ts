import { Alert, type AlertButton } from "react-native";
import { isSyntheticSearchId } from "../api/parsers";
import type { SinkLink } from "../api/types";
import type { DeleteLinkResult } from "./provider";

export function hasUploadedAssets(link: SinkLink): boolean {
  return Boolean(
    link.image?.startsWith("/_assets/") || link.favicon?.startsWith("/_assets/")
  );
}

export function confirmDeleteLink({
  link,
  serverDisplay,
  deleteLink,
  onSuccess,
  onError,
}: {
  link: SinkLink;
  serverDisplay: string;
  deleteLink: (
    link: SinkLink,
    options?: { deleteAssets?: boolean }
  ) => Promise<DeleteLinkResult>;
  onSuccess: () => void;
  onError: (message?: string) => void;
}) {
  const host = link.domain?.trim() || serverDisplay;
  // Lightweight search items omit image/favicon fields; offer asset cleanup too so R2 files aren't orphaned.
  const offerAssetsOption =
    hasUploadedAssets(link) || isSyntheticSearchId(link.id);
  let busy = false;

  const runDelete = async (deleteAssets: boolean) => {
    if (busy) return;
    busy = true;
    const res = await deleteLink(link, { deleteAssets });
    if (res.ok) {
      onSuccess();
    } else if (!res.unauthorized) {
      onError(res.message);
    }
  };

  const buttons: AlertButton[] = [{ text: "Cancel", style: "cancel" }];

  if (offerAssetsOption) {
    buttons.push({
      text: "Delete Link Only",
      style: "destructive",
      onPress: () => {
        void runDelete(false);
      },
    });
    buttons.push({
      text: "Delete Link & Assets",
      style: "destructive",
      onPress: () => {
        void runDelete(true);
      },
    });
  } else {
    buttons.push({
      text: "Delete",
      style: "destructive",
      onPress: () => {
        void runDelete(false);
      },
    });
  }

  Alert.alert(
    "Delete Link",
    offerAssetsOption
      ? `Delete ${host}/${link.slug}? You can also remove any uploaded preview images.`
      : `Delete ${host}/${link.slug}? This cannot be undone.`,
    buttons
  );
}
