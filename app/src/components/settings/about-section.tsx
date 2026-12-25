import Constants from 'expo-constants'
import { ArrowUpRight, Code2, Compass, Info, MessageSquare, ShieldCheck } from 'lucide-react-native'
import { StyleSheet, Text, View } from 'react-native'

import { ActionRow, BklitCard, Hairline, SectionLabel } from '@/components/ui'
import { useI18n } from '@/lib/i18n/provider'
import { openExternalUrl } from '@/lib/links/actions'
import { useAppTheme } from '@/lib/theme/provider'

import { APP_CONFIG } from '../../../../shared/config/app'

export function AboutSection() {
  const { colors } = useAppTheme()
  const { t } = useI18n()
  const appVersion = Constants.expoConfig?.version ?? '2.0.0'

  return (
    <View>
      <SectionLabel>{t('settings.about')}</SectionLabel>
      <BklitCard>
        <ActionRow
          icon={<Info color={colors.fg} size={15} strokeWidth={2} />}
          title={t('settings.version')}
          trailing={<Text style={[styles.versionText, { color: colors.muted }]}>{appVersion}</Text>}
        />
        <Hairline />
        <ActionRow
          icon={<Compass color={colors.fg} size={15} strokeWidth={2} />}
          onPress={() => {
            void openExternalUrl('https://sink.cool')
          }}
          title={t('settings.website')}
          trailing={<ArrowUpRight color={colors.subtle} size={15} strokeWidth={2} />}
        />
        <Hairline />
        <ActionRow
          icon={<ShieldCheck color={colors.fg} size={15} strokeWidth={2} />}
          onPress={() => {
            void openExternalUrl(APP_CONFIG.privacyPolicy)
          }}
          title={t('settings.privacy_policy')}
          trailing={<ArrowUpRight color={colors.subtle} size={15} strokeWidth={2} />}
        />
        <Hairline />
        <ActionRow
          icon={<Code2 color={colors.fg} size={15} strokeWidth={2} />}
          onPress={() => {
            void openExternalUrl('https://github.com/miantiao-me/Sink')
          }}
          title={t('settings.github')}
          trailing={<ArrowUpRight color={colors.subtle} size={15} strokeWidth={2} />}
        />
        <Hairline />
        <ActionRow
          icon={<MessageSquare color={colors.fg} size={15} strokeWidth={2} />}
          onPress={() => {
            void openExternalUrl('https://github.com/miantiao-me/Sink/issues')
          }}
          title={t('settings.report_issue')}
          trailing={<ArrowUpRight color={colors.subtle} size={15} strokeWidth={2} />}
        />
      </BklitCard>
    </View>
  )
}

const styles = StyleSheet.create({
  versionText: {
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
})
