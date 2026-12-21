import { Alert, type AlertButton } from "react-native";
import { isSyntheticSearchId } from "../api/parsers";
import type { SinkLink } from "../api/types";
import { t } from "../i18n";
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

  const buttons: AlertButton[] = [{ text: t("common.cancel"), style: "cancel" }];

  if (offerAssetsOption) {
    buttons.push({
      text: t("links.delete_link_only"),
      style: "destructive",
      onPress: () => {
        void runDelete(false);
      },
    });
    buttons.push({
      text: t("links.delete_link_and_assets"),
      style: "destructive",
      onPress: () => {
        void runDelete(true);
      },
    });
  } else {
    buttons.push({
      text: t("common.delete"),
      style: "destructive",
      onPress: () => {
        void runDelete(false);
      },
    });
  }

  const url = `${host}/${link.slug}`;
  Alert.alert(
    t("links.delete_title"),
    offerAssetsOption
      ? t("links.delete_confirm_assets", { url })
      : t("links.delete_confirm", { url }),
    buttons
  );
}
