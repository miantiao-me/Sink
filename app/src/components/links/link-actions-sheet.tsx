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
        title="Copy Short Link"
      />
      <Hairline />
      <ActionRow
        icon={<Share2 color={colors.fg} size={15} strokeWidth={2} />}
        onPress={() => fire("share")}
        title="Share Link"
      />
      <Hairline />
      <ActionRow
        icon={<QrCode color={colors.fg} size={15} strokeWidth={2} />}
        onPress={() => fire("qr")}
        title="Show QR Code"
      />
      <Hairline />
      <ActionRow
        icon={<ExternalLink color={colors.fg} size={15} strokeWidth={2} />}
        onPress={() => fire("open")}
        title="Open Destination"
      />
      <Hairline />
      <ActionRow
        icon={<BarChart3 color={colors.fg} size={15} strokeWidth={2} />}
        onPress={() => fire("stats")}
        title="View Analytics"
      />
      <Hairline />
      <ActionRow
        icon={<Pencil color={colors.fg} size={15} strokeWidth={2} />}
        onPress={() => fire("edit")}
        title="Edit Link"
      />
      <Hairline />
      <ActionRow
        destructive
        icon={<Trash2 color={colors.negative} size={15} strokeWidth={2} />}
        onPress={() => fire("delete")}
        title="Delete Link"
      />
    </BottomSheet>
  );
}
