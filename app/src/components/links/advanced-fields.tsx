import * as Haptics from 'expo-haptics'
import { Clock, Globe, Lock, SlidersHorizontal, Sparkles, Tag } from 'lucide-react-native'
import { useEffect, useMemo, useState } from 'react'
import { View } from 'react-native'

import { BklitCard, Hairline, SectionLabel } from '@/components/ui'
import type { LinkEditorFields } from '@/lib/api/payload'
import { formatRowDate, isValidDestinationURL } from '@/lib/formatters'
import { useI18n } from '@/lib/i18n/provider'
import { extractUtmParams, UTM_KEYS } from '@/lib/links/url-params'
import type { EditorBusyTask } from '@/lib/links/use-link-editor'
import { useSession } from '@/lib/session/provider'
import { useAppTheme } from '@/lib/theme/provider'

import { AccordionHeader } from './advanced/accordion-section'
import { BehaviorGroup } from './advanced/behavior-group'
import { ExpirationGroup } from './advanced/expiration-group'
import { OgGroup } from './advanced/og-group'
import { PasswordGroup } from './advanced/password-group'
import { RedirectsGroup } from './advanced/redirects-group'
import { UtmGroup } from './advanced/utm-group'

export type AdvancedGroup = 'expiration' | 'password' | 'utm' | 'og' | 'redirects' | 'behavior'

interface AdvancedFieldsProps {
  fields: LinkEditorFields
  isEditing: boolean
  hadStoredPassword?: boolean
  busy: EditorBusyTask
  forceOpenGroup?: AdvancedGroup | null
  onChange: (patch: Partial<LinkEditorFields>) => void
  onSuggestAiOg: () => void
  onUploadImage: () => void
  onUploadFavicon: () => void
}

export function AdvancedFields({
  fields,
  isEditing,
  hadStoredPassword = false,
  busy,
  forceOpenGroup,
  onChange,
  onSuggestAiOg,
  onUploadImage,
  onUploadFavicon,
}: AdvancedFieldsProps) {
  const { colors } = useAppTheme()
  const { t } = useI18n()
  const {
    isAdmin,
    disableOg: defaultDisableOg,
    redirectWithQuery: defaultRedirectWithQuery,
    instanceConfig,
  } = useSession()

  const [openGroups, setOpenGroups] = useState<Set<AdvancedGroup>>(() => new Set())
  const [mountNow] = useState(() => new Date())

  useEffect(() => {
    if (!forceOpenGroup) return
    setOpenGroups((prev) => {
      if (prev.has(forceOpenGroup)) return prev
      const next = new Set(prev)
      next.add(forceOpenGroup)
      return next
    })
  }, [forceOpenGroup])

  const toggleGroup = (group: AdvancedGroup) => {
    Haptics.selectionAsync().catch(() => {})
    setOpenGroups((prev) => {
      const next = new Set(prev)
      if (next.has(group)) next.delete(group)
      else next.add(group)
      return next
    })
  }

  const expSec = Math.floor(fields.expirationDate.getTime() / 1000)
  const isExpirationPast = fields.hasExpiration && expSec <= Math.floor(mountNow.getTime() / 1000)
  const expirationSummary = fields.hasExpiration
    ? isExpirationPast
      ? t('common.expired')
      : formatRowDate(expSec)
    : t('common.never')

  const passwordSummary = fields.hasPassword
    ? fields.passwordInput.trim().length > 0
      ? isEditing && hadStoredPassword
        ? t('detail.updated')
        : t('editor.password_protected')
      : isEditing && hadStoredPassword
        ? t('editor.password_protected')
        : t('editor.password_required')
    : t('common.off')

  const ogParts = [
    fields.title.trim() ? t('editor.og_summary_title') : null,
    fields.image.trim() ? t('editor.og_summary_image') : null,
    fields.favicon.trim() ? t('editor.og_summary_icon') : null,
  ].filter(Boolean)
  const ogHasCustom = ogParts.length > 0 || Boolean(fields.description.trim())
  const ogSummary =
    ogParts.length > 0
      ? ogParts.join(' · ')
      : fields.description.trim()
        ? t('common.custom')
        : t('common.auto')

  const redirectCount =
    (fields.apple.trim() ? 1 : 0) +
    (fields.google.trim() ? 1 : 0) +
    fields.geoEntries.filter((g) => g.country.trim() || g.url.trim()).length
  const redirectSummary =
    redirectCount > 0
      ? redirectCount === 1
        ? t('editor.rule_one', { count: redirectCount })
        : t('editor.rule_many', { count: redirectCount })
      : t('common.none')

  const showProxyToggle =
    isAdmin && (fields.proxy || (instanceConfig ? instanceConfig.linkProxyEnabled : true))

  const behaviorCount = [
    fields.redirectWithQuery !== defaultRedirectWithQuery,
    fields.cloaking,
    fields.disableOg !== defaultDisableOg,
    fields.proxy,
    fields.unsafe,
  ].filter(Boolean).length
  const behaviorSummary =
    behaviorCount > 0 ? t('editor.custom_count', { count: behaviorCount }) : t('common.default')

  const hasValidUrlForUtm = isValidDestinationURL(fields.url)
  const utmValues = useMemo(() => extractUtmParams(fields.url), [fields.url])
  const utmActiveCount = UTM_KEYS.filter((key) => utmValues[key].trim().length > 0).length
  const utmSummary =
    utmActiveCount > 0 ? t('editor.utm_set_count', { count: utmActiveCount }) : t('common.none')

  return (
    <View>
      <SectionLabel>{t('editor.options')}</SectionLabel>
      <BklitCard>
        <AccordionHeader
          active={fields.hasExpiration}
          danger={isExpirationPast}
          icon={<Clock color={colors.fg} size={15} strokeWidth={2} />}
          onToggle={() => toggleGroup('expiration')}
          open={openGroups.has('expiration')}
          summary={expirationSummary}
          title={t('editor.expiration')}
        />
        {openGroups.has('expiration') ? (
          <ExpirationGroup
            expirationDate={fields.expirationDate}
            expSec={expSec}
            hasExpiration={fields.hasExpiration}
            isExpirationPast={isExpirationPast}
            mountNow={mountNow}
            onChange={onChange}
          />
        ) : null}

        <Hairline />
        <AccordionHeader
          active={fields.hasPassword}
          icon={<Lock color={colors.fg} size={15} strokeWidth={2} />}
          onToggle={() => toggleGroup('password')}
          open={openGroups.has('password')}
          summary={passwordSummary}
          title={t('editor.password')}
        />
        {openGroups.has('password') ? (
          <PasswordGroup
            hadStoredPassword={hadStoredPassword}
            hasPassword={fields.hasPassword}
            isEditing={isEditing}
            onChange={onChange}
            passwordInput={fields.passwordInput}
          />
        ) : null}

        <Hairline />
        <AccordionHeader
          active={utmActiveCount > 0}
          icon={<Tag color={colors.fg} size={15} strokeWidth={2} />}
          onToggle={() => toggleGroup('utm')}
          open={openGroups.has('utm')}
          summary={utmSummary}
          title={t('editor.utm_title')}
        />
        {openGroups.has('utm') ? (
          <UtmGroup
            hasValidUrl={hasValidUrlForUtm}
            onChange={onChange}
            url={fields.url}
            utmValues={utmValues}
          />
        ) : null}

        <Hairline />
        <AccordionHeader
          active={ogHasCustom}
          icon={<Sparkles color={colors.fg} size={15} strokeWidth={2} />}
          onToggle={() => toggleGroup('og')}
          open={openGroups.has('og')}
          summary={ogSummary}
          title={t('editor.og_title')}
        />
        {openGroups.has('og') ? (
          <OgGroup
            busy={busy}
            description={fields.description}
            favicon={fields.favicon}
            image={fields.image}
            onChange={onChange}
            onSuggestAiOg={onSuggestAiOg}
            onUploadFavicon={onUploadFavicon}
            onUploadImage={onUploadImage}
            title={fields.title}
          />
        ) : null}

        <Hairline />
        <AccordionHeader
          active={redirectCount > 0}
          icon={<Globe color={colors.fg} size={15} strokeWidth={2} />}
          onToggle={() => toggleGroup('redirects')}
          open={openGroups.has('redirects')}
          summary={redirectSummary}
          title={t('editor.redirects_title')}
        />
        {openGroups.has('redirects') ? (
          <RedirectsGroup
            apple={fields.apple}
            geoEntries={fields.geoEntries}
            google={fields.google}
            onChange={onChange}
          />
        ) : null}

        <Hairline />
        <AccordionHeader
          active={behaviorCount > 0}
          icon={<SlidersHorizontal color={colors.fg} size={15} strokeWidth={2} />}
          onToggle={() => toggleGroup('behavior')}
          open={openGroups.has('behavior')}
          summary={behaviorSummary}
          title={t('editor.behavior_title')}
        />
        {openGroups.has('behavior') ? (
          <BehaviorGroup
            cloaking={fields.cloaking}
            defaultDisableOg={defaultDisableOg}
            defaultRedirectWithQuery={defaultRedirectWithQuery}
            disableOg={fields.disableOg}
            onChange={onChange}
            proxy={fields.proxy}
            redirectWithQuery={fields.redirectWithQuery}
            showProxyToggle={showProxyToggle}
            unsafe={fields.unsafe}
          />
        ) : null}
      </BklitCard>
    </View>
  )
}
