import { Text, TextInput, View } from 'react-native'

import { Hairline } from '@/components/ui'
import type { LinkEditorFields } from '@/lib/api/payload'
import type { AppMessageKey } from '@/lib/i18n'
import { useI18n } from '@/lib/i18n/provider'
import { applyUtmParam, UTM_KEYS, type UtmParamKey } from '@/lib/links/url-params'
import { useAppTheme } from '@/lib/theme/provider'

import { advancedStyles } from './accordion-section'

const UTM_LABEL_KEYS: Record<
  UtmParamKey,
  { labelKey: AppMessageKey; placeholderKey: AppMessageKey }
> = {
  utm_source: {
    labelKey: 'editor.utm_source_label',
    placeholderKey: 'editor.utm_source_placeholder',
  },
  utm_medium: {
    labelKey: 'editor.utm_medium_label',
    placeholderKey: 'editor.utm_medium_placeholder',
  },
  utm_campaign: {
    labelKey: 'editor.utm_campaign_label',
    placeholderKey: 'editor.utm_campaign_placeholder',
  },
  utm_term: {
    labelKey: 'editor.utm_term_label',
    placeholderKey: 'editor.utm_term_placeholder',
  },
  utm_content: {
    labelKey: 'editor.utm_content_label',
    placeholderKey: 'editor.utm_content_placeholder',
  },
}

interface UtmGroupProps {
  url: string
  hasValidUrl: boolean
  utmValues: Record<UtmParamKey, string>
  onChange: (patch: Partial<LinkEditorFields>) => void
}

export function UtmGroup({ url, hasValidUrl, utmValues, onChange }: UtmGroupProps) {
  const { colors } = useAppTheme()
  const { t } = useI18n()

  return (
    <View style={advancedStyles.groupBody}>
      {!hasValidUrl ? (
        <View style={advancedStyles.stackedInput}>
          <Text style={[advancedStyles.helperText, { color: colors.muted }]}>
            {t('editor.utm_need_url')}
          </Text>
        </View>
      ) : (
        UTM_KEYS.map((key, idx) => (
          <View key={key}>
            <View style={advancedStyles.stackedInput}>
              <Text style={[advancedStyles.subFieldLabel, { color: colors.muted }]}>
                {t(UTM_LABEL_KEYS[key].labelKey)} ({key})
              </Text>
              <TextInput
                autoCapitalize="none"
                autoCorrect={false}
                onChangeText={(val) => onChange({ url: applyUtmParam(url, key, val) })}
                placeholder={t(UTM_LABEL_KEYS[key].placeholderKey)}
                placeholderTextColor={colors.subtle}
                style={[advancedStyles.input, advancedStyles.mono, { color: colors.fg }]}
                value={utmValues[key]}
              />
            </View>
            {idx < UTM_KEYS.length - 1 ? <Hairline /> : null}
          </View>
        ))
      )}
    </View>
  )
}
