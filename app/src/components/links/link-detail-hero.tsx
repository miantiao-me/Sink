import { Copy, ExternalLink, Lock, Pencil, QrCode, Share2 } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import { BklitCard, Favicon, MONO_FONT } from '@/components/ui'
import type { SinkLink } from '@/lib/api/types'
import { displayShortURL, formatDestinationPreview, formatExpirationStatus } from '@/lib/formatters'
import { useI18n } from '@/lib/i18n/provider'
import { useAppTheme } from '@/lib/theme/provider'
import { BKLIT_RADIUS } from '@/lib/theme/tokens'

interface LinkDetailHeroProps {
  link: SinkLink
  shortURL: string
  showInlineEditAction: boolean
  onCopy: () => void
  onShare: () => void
  onOpenQr: () => void
  onEdit: () => void
  onOpen: () => void
}

export function LinkDetailHero({
  link,
  shortURL,
  showInlineEditAction,
  onCopy,
  onShare,
  onOpenQr,
  onEdit,
  onOpen,
}: LinkDetailHeroProps) {
  const { colors } = useAppTheme()
  const { t } = useI18n()
  const expStatus = formatExpirationStatus(link.expiration)

  return (
    <BklitCard padded>
      <View style={styles.hero}>
        <Favicon customFavicon={link.favicon} radius={16} size={56} url={link.url} />

        <Pressable
          onPress={onCopy}
          style={({ pressed }) => [styles.heroUrlWrap, { opacity: pressed ? 0.65 : 1 }]}
        >
          <Text
            ellipsizeMode="middle"
            numberOfLines={1}
            style={[styles.heroUrl, { color: colors.fg }]}
          >
            {displayShortURL(shortURL)}
          </Text>
        </Pressable>

        <Pressable onPress={onOpen} style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1 })}>
          <Text
            ellipsizeMode="middle"
            numberOfLines={2}
            style={[styles.heroDest, { color: colors.muted }]}
          >
            {formatDestinationPreview(link.url)}
          </Text>
        </Pressable>

        {expStatus || link.password ? (
          <View style={styles.statusRow}>
            {expStatus ? (
              <View
                style={[
                  styles.statusPill,
                  {
                    backgroundColor: expStatus.expired ? colors.negativeBg : colors.surfaceMuted,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.statusPillText,
                    {
                      color: expStatus.expired ? colors.negative : colors.muted,
                    },
                  ]}
                >
                  {expStatus.label}
                </Text>
              </View>
            ) : null}
            {link.password ? (
              <View style={[styles.statusPill, { backgroundColor: colors.surfaceMuted }]}>
                <Lock color={colors.muted} size={11} strokeWidth={2.2} />
                <Text style={[styles.statusPillText, { color: colors.muted }]}>
                  {t('detail.password_protected')}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={styles.heroActions}>
          <QuickActionButton
            icon={<Copy color={colors.fg} size={16} strokeWidth={2} />}
            label={t('common.copy')}
            onPress={onCopy}
          />
          <QuickActionButton
            icon={<Share2 color={colors.fg} size={16} strokeWidth={2} />}
            label={t('common.share')}
            onPress={onShare}
          />
          <QuickActionButton
            icon={<QrCode color={colors.fg} size={16} strokeWidth={2} />}
            label={t('detail.qr_short')}
            onPress={onOpenQr}
          />
          {showInlineEditAction ? (
            <QuickActionButton
              icon={<Pencil color={colors.fg} size={16} strokeWidth={2} />}
              label={t('common.edit')}
              onPress={onEdit}
            />
          ) : (
            <QuickActionButton
              icon={<ExternalLink color={colors.fg} size={16} strokeWidth={2} />}
              label={t('common.open')}
              onPress={onOpen}
            />
          )}
        </View>
      </View>
    </BklitCard>
  )
}

function QuickActionButton({
  icon,
  label,
  onPress,
}: {
  icon: ReactNode
  label: string
  onPress: () => void
}) {
  const { colors } = useAppTheme()
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.quickBtn,
        {
          backgroundColor: colors.surfaceMuted,
          borderColor: colors.border,
          opacity: pressed ? 0.72 : 1,
          transform: [{ scale: pressed ? 0.96 : 1 }],
        },
      ]}
    >
      {icon}
      <Text style={[styles.quickBtnLabel, { color: colors.fg }]}>{label}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  hero: {
    alignItems: 'center',
    gap: 8,
  },
  heroUrlWrap: {
    marginTop: 4,
  },
  heroUrl: {
    fontFamily: MONO_FONT,
    fontSize: 19,
    lineHeight: 24,
    fontWeight: '700',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  heroDest: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
  statusRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
    marginTop: 2,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BKLIT_RADIUS.pill,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  heroActions: {
    flexDirection: 'row',
    gap: 8,
    width: '100%',
    marginTop: 8,
  },
  quickBtn: {
    flex: 1,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 10,
    borderRadius: BKLIT_RADIUS.control,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  quickBtnLabel: {
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '600',
  },
})
