import { View } from 'react-native'

import { Hairline, ToggleRow } from '@/components/ui'
import type { LinkEditorFields } from '@/lib/api/payload'
import { useI18n } from '@/lib/i18n/provider'

import { advancedStyles } from './accordion-section'

interface BehaviorGroupProps {
  redirectWithQuery: boolean
  cloaking: boolean
  disableOg: boolean
  proxy: boolean
  unsafe: boolean
  defaultRedirectWithQuery: boolean
  defaultDisableOg: boolean
  showProxyToggle: boolean
  onChange: (patch: Partial<LinkEditorFields>) => void
}

export function BehaviorGroup({
  redirectWithQuery,
  cloaking,
  disableOg,
  proxy,
  unsafe,
  defaultRedirectWithQuery,
  defaultDisableOg,
  showProxyToggle,
  onChange,
}: BehaviorGroupProps) {
  const { t } = useI18n()

  return (
    <View style={advancedStyles.groupBody}>
      <ToggleRow
        caption={
          redirectWithQuery === defaultRedirectWithQuery
            ? t('editor.redirect_with_query_default')
            : t('editor.redirect_with_query_override')
        }
        onValueChange={(v) => onChange({ redirectWithQuery: v })}
        title={t('editor.redirect_with_query')}
        value={redirectWithQuery}
      />
      <Hairline />
      <ToggleRow
        caption={t('editor.cloaking_desc')}
        onValueChange={(v) => onChange(v ? { cloaking: true, proxy: false } : { cloaking: false })}
        title={t('editor.cloaking')}
        value={cloaking}
      />
      <Hairline />
      <ToggleRow
        caption={
          disableOg === defaultDisableOg
            ? t('editor.disable_og_default')
            : t('editor.disable_og_override')
        }
        onValueChange={(v) => onChange({ disableOg: v })}
        title={t('editor.disable_og')}
        value={disableOg}
      />
      {showProxyToggle ? (
        <>
          <Hairline />
          <ToggleRow
            caption={t('editor.proxy_mode_desc')}
            onValueChange={(v) => onChange(v ? { proxy: true, cloaking: false } : { proxy: false })}
            title={t('editor.proxy_mode')}
            value={proxy}
          />
        </>
      ) : null}
      <Hairline />
      <ToggleRow
        caption={t('editor.mark_unsafe_desc')}
        onValueChange={(v) => onChange({ unsafe: v })}
        title={t('editor.mark_unsafe')}
        value={unsafe}
      />
    </View>
  )
}
