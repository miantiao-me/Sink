import { Image } from 'expo-image'
import { EyeOff, Globe, Link2, Radio, ShieldAlert, Smartphone } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { BklitCard, Hairline, MONO_FONT, SectionLabel, ValueRow } from '@/components/ui'
import type { SinkLink } from '@/lib/api/types'
import {
  countryFlag,
  displayShortURL,
  formatDestinationPreview,
  formatDetailTimestamp,
  resolveAssetURL,
} from '@/lib/formatters'
import type { AppMessageKey } from '@/lib/i18n'
import { useI18n } from '@/lib/i18n/provider'
import { openExternalUrl } from '@/lib/links/actions'
import { useAppTheme } from '@/lib/theme/provider'
import { BKLIT_SPACING } from '@/lib/theme/tokens'

export function LinkOgPreviewCard({
  link,
  shortURL,
  serverURL,
}: {
  link: SinkLink
  shortURL: string
  serverURL: string
}) {
  const { colors } = useAppTheme()
  const { t } = useI18n()
  const ogImageUri = resolveAssetURL(serverURL, link.image)
  if (!link.title && !link.description && !ogImageUri) return null

  return (
    <View>
      <SectionLabel>{t('detail.social_preview')}</SectionLabel>
      <BklitCard>
        {ogImageUri ? (
          <Image
            contentFit="cover"
            source={{ uri: ogImageUri }}
            style={[styles.ogBanner, { backgroundColor: colors.surfaceMuted }]}
            transition={150}
          />
        ) : null}
        <View style={styles.ogBody}>
          <Text numberOfLines={1} style={[styles.ogDomain, { color: colors.subtle }]}>
            {displayShortURL(shortURL)}
          </Text>
          {link.title ? (
            <Text numberOfLines={2} style={[styles.ogTitle, { color: colors.fg }]}>
              {link.title}
            </Text>
          ) : null}
          {link.description ? (
            <Text numberOfLines={3} style={[styles.ogDesc, { color: colors.muted }]}>
              {link.description}
            </Text>
          ) : null}
        </View>
      </BklitCard>
    </View>
  )
}

export function LinkRoutingCard({ link }: { link: SinkLink }) {
  const { t } = useI18n()
  const geoEntries = link.geo ? Object.entries(link.geo) : []
  if (!link.apple && !link.google && geoEntries.length === 0) return null

  return (
    <View>
      <SectionLabel>{t('detail.redirects')}</SectionLabel>
      <BklitCard>
        {link.apple ? (
          <ValueRow
            label={t('detail.app_store')}
            mono
            onPress={() => {
              void openExternalUrl(link.apple!)
            }}
            value={formatDestinationPreview(link.apple)}
          />
        ) : null}
        {link.apple && (link.google || geoEntries.length > 0) ? <Hairline /> : null}
        {link.google ? (
          <ValueRow
            label={t('detail.google_play')}
            mono
            onPress={() => {
              void openExternalUrl(link.google!)
            }}
            value={formatDestinationPreview(link.google)}
          />
        ) : null}
        {link.google && geoEntries.length > 0 ? <Hairline /> : null}
        {geoEntries.map(([code, dest], idx) => (
          <View key={code}>
            <ValueRow
              label={`${countryFlag(code)} ${code}`}
              mono
              onPress={() => {
                void openExternalUrl(dest)
              }}
              value={formatDestinationPreview(dest)}
            />
            {idx < geoEntries.length - 1 ? <Hairline /> : null}
          </View>
        ))}
      </BklitCard>
    </View>
  )
}

export function LinkMetadataCard({ link, onOpen }: { link: SinkLink; onOpen: () => void }) {
  const { colors } = useAppTheme()
  const { t } = useI18n()
  const featureBadges = collectFeatureBadges(link, colors.muted, colors.warning, t)

  return (
    <View>
      <SectionLabel>{t('detail.details')}</SectionLabel>
      <BklitCard>
        <ValueRow label={t('detail.destination')} mono onPress={onOpen} value={link.url} />
        {link.domain ? (
          <>
            <Hairline />
            <ValueRow label={t('detail.domain')} mono value={link.domain} />
          </>
        ) : null}
        {link.createdAt ? (
          <>
            <Hairline />
            <ValueRow label={t('detail.created')} value={formatDetailTimestamp(link.createdAt)} />
          </>
        ) : null}
        {link.updatedAt ? (
          <>
            <Hairline />
            <ValueRow label={t('detail.updated')} value={formatDetailTimestamp(link.updatedAt)} />
          </>
        ) : null}
        {link.expiration && link.expiration > 0 ? (
          <>
            <Hairline />
            <ValueRow label={t('detail.expires')} value={formatDetailTimestamp(link.expiration)} />
          </>
        ) : null}
        {link.comment ? (
          <>
            <Hairline />
            <ValueRow label={t('detail.comment')} value={link.comment} />
          </>
        ) : null}
        {link.tags && link.tags.length > 0 ? (
          <>
            <Hairline />
            <ChipRow title={t('detail.tags')}>
              {link.tags.map((tag) => (
                <BadgeChip key={tag} label={`#${tag}`} />
              ))}
            </ChipRow>
          </>
        ) : null}
        {featureBadges.length > 0 ? (
          <>
            <Hairline />
            <ChipRow title={t('detail.behavior')}>
              {featureBadges.map((b) => (
                <BadgeChip icon={b.icon} key={b.label} label={b.label} warn={b.warn} />
              ))}
            </ChipRow>
          </>
        ) : null}
      </BklitCard>
    </View>
  )
}

function collectFeatureBadges(
  link: SinkLink,
  muted: string,
  warning: string,
  t: (key: AppMessageKey, vars?: Record<string, string | number>) => string,
): { label: string; icon: ReactNode; warn?: boolean }[] {
  const badges: { label: string; icon: ReactNode; warn?: boolean }[] = []
  if (link.cloaking) {
    badges.push({
      label: t('detail.badge_cloaking'),
      icon: <EyeOff color={muted} size={12} strokeWidth={2.1} />,
    })
  }
  if (link.redirectWithQuery) {
    badges.push({
      label: t('detail.badge_pass_query'),
      icon: <Link2 color={muted} size={12} strokeWidth={2.1} />,
    })
  }
  if (link.disableOg) {
    badges.push({
      label: t('detail.badge_og_disabled'),
      icon: <EyeOff color={muted} size={12} strokeWidth={2.1} />,
    })
  }
  if (link.proxy) {
    badges.push({
      label: t('detail.badge_proxy'),
      icon: <Radio color={muted} size={12} strokeWidth={2.1} />,
    })
  }
  if (link.unsafe) {
    badges.push({
      label: t('detail.badge_unsafe'),
      icon: <ShieldAlert color={warning} size={12} strokeWidth={2.1} />,
      warn: true,
    })
  }
  if (link.apple || link.google) {
    badges.push({
      label: t('detail.badge_device_redirect'),
      icon: <Smartphone color={muted} size={12} strokeWidth={2.1} />,
    })
  }
  if (link.geo && Object.keys(link.geo).length > 0) {
    badges.push({
      label: t('detail.badge_geo', { count: Object.keys(link.geo).length }),
      icon: <Globe color={muted} size={12} strokeWidth={2.1} />,
    })
  }
  return badges
}

function ChipRow({ title, children }: { title: string; children: ReactNode }) {
  const { colors } = useAppTheme()
  return (
    <View style={styles.chipSection}>
      <Text style={[styles.chipTitle, { color: colors.fg }]}>{title}</Text>
      <View style={styles.chipWrap}>{children}</View>
    </View>
  )
}

function BadgeChip({ label, icon, warn }: { label: string; icon?: ReactNode; warn?: boolean }) {
  const { colors } = useAppTheme()
  return (
    <View
      style={[
        styles.chip,
        {
          backgroundColor: warn ? colors.warningBg : colors.surfaceMuted,
          borderColor: colors.border,
        },
      ]}
    >
      {icon}
      <Text style={[styles.chipText, { color: warn ? colors.warning : colors.fg }]}>{label}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  ogBanner: {
    width: '100%',
    aspectRatio: 1.91,
  },
  ogBody: {
    padding: BKLIT_SPACING.cardPad,
    gap: 4,
  },
  ogDomain: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    textTransform: 'uppercase',
  },
  ogTitle: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
  },
  ogDesc: {
    fontSize: 13,
    lineHeight: 18,
  },
  chipSection: {
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingVertical: 12,
    gap: 8,
  },
  chipTitle: {
    fontSize: 15,
    fontWeight: '500',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '500',
  },
})
