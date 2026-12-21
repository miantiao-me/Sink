import {
  BarChart3,
  Copy,
  ExternalLink,
  Pencil,
  QrCode,
  Share2,
  Trash2,
} from "lucide-react-native";
import { ActionRow, BottomSheet, Hairline } from "@/components/ui";
import type { SinkLink } from "@/lib/api/types";
import { displayShortURL } from "@/lib/formatters";
import { useI18n } from "@/lib/i18n/provider";
import { useAppTheme } from "@/lib/theme/provider";

export type LinkSheetAction =
  | "copy"
  | "share"
  | "open"
  | "qr"
  | "edit"
  | "stats"
  | "delete";

interface LinkActionsSheetProps {
  link: SinkLink | null;
  shortURL: string;
  onClose: () => void;
  onSelect: (action: LinkSheetAction, link: SinkLink) => void;
}

export function LinkActionsSheet({
  link,
  shortURL,
  onClose,
  onSelect,
}: LinkActionsSheetProps) {
  const { colors } = useAppTheme();
  const { t } = useI18n();

  if (!link) return null;

  const fire = (action: LinkSheetAction) => {
    onClose();
    onSelect(action, link);
  };

  return (
    <BottomSheet
      onClose={onClose}
      subtitle={link.url}
      title={displayShortURL(shortURL)}
      visible
    >
      <ActionRow
        icon={<Copy color={colors.fg} size={15} strokeWidth={2} />}
        onPress={() => fire("copy")}
        title={t("links.action_copy")}
      />
      <Hairline />
      <ActionRow
        icon={<Share2 color={colors.fg} size={15} strokeWidth={2} />}
        onPress={() => fire("share")}
        title={t("links.action_share")}
      />
      <Hairline />
      <ActionRow
        icon={<QrCode color={colors.fg} size={15} strokeWidth={2} />}
        onPress={() => fire("qr")}
        title={t("links.action_qr")}
      />
      <Hairline />
      <ActionRow
        icon={<ExternalLink color={colors.fg} size={15} strokeWidth={2} />}
        onPress={() => fire("open")}
        title={t("links.action_open")}
      />
      <Hairline />
      <ActionRow
        icon={<BarChart3 color={colors.fg} size={15} strokeWidth={2} />}
        onPress={() => fire("stats")}
        title={t("links.action_stats")}
      />
      <Hairline />
      <ActionRow
        icon={<Pencil color={colors.fg} size={15} strokeWidth={2} />}
        onPress={() => fire("edit")}
        title={t("links.action_edit")}
      />
      <Hairline />
      <ActionRow
        destructive
        icon={<Trash2 color={colors.negative} size={15} strokeWidth={2} />}
        onPress={() => fire("delete")}
        title={t("links.action_delete")}
      />
    </BottomSheet>
  );
}
