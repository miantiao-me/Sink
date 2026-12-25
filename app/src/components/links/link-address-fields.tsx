import * as Clipboard from 'expo-clipboard'
import { ArrowUpRight, Check, ClipboardPaste, Dices, Lock, Sparkles, X } from 'lucide-react-native'
import { type ComponentRef, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'

import {
  ActionRow,
  BklitCard,
  BottomSheet,
  Hairline,
  MONO_FONT,
  showToast,
  SkeletonBox,
} from '@/components/ui'
import { buildShortURL, displayShortURL, extractFirstURL } from '@/lib/formatters'
import { useI18n } from '@/lib/i18n/provider'
import { navigateToLinkDetailFromModal } from '@/lib/links/actions'
import { stripTrackingParams } from '@/lib/links/url-params'
import type { EditorBusyTask, useLinkEditor } from '@/lib/links/use-link-editor'
import { useSession } from '@/lib/session/provider'
import { useAppTheme } from '@/lib/theme/provider'
import { BKLIT_RADIUS, BKLIT_SPACING } from '@/lib/theme/tokens'

import { editorFieldStyles } from './link-editor-field-styles'

export function LinkAddressFields({
  editor,
  busy,
  hasError,
}: {
  editor: ReturnType<typeof useLinkEditor>
  busy: EditorBusyTask
  hasError: boolean
}) {
  const { colors } = useAppTheme()
  const { t } = useI18n()
  const { serverURL, serverDisplay, instanceConfig } = useSession()
  const slugRef = useRef<ComponentRef<typeof TextInput>>(null)
  const [domainOpen, setDomainOpen] = useState(false)

  const domains = instanceConfig?.domains ?? []
  const existingDomain = editor.existing?.domain
  const domainOptions =
    existingDomain && !domains.includes(existingDomain) ? [existingDomain, ...domains] : domains

  const urlCleanResult = useMemo(() => stripTrackingParams(editor.fields.url), [editor.fields.url])

  const activeHostDisplay = editor.fields.domain.trim() || serverDisplay
  const duplicateLink = editor.duplicateLink
  const duplicateShortUrl = duplicateLink
    ? buildShortURL(serverURL, duplicateLink.slug, duplicateLink.domain)
    : null

  const handlePasteUrl = async () => {
    const raw = (await Clipboard.getStringAsync()).trim()
    const extracted = extractFirstURL(raw) ?? raw
    if (!extracted) {
      showToast(t('common.clipboard_empty'), 'error')
      return
    }
    editor.patchFields({ url: extracted })
    editor.clearErrorKind('url')
  }

  return (
    <BklitCard dangerBorder={hasError}>
      <View style={editorFieldStyles.stackedField}>
        <View style={styles.labelRow}>
          <Text style={[editorFieldStyles.fieldLabel, { color: colors.muted }]}>
            {t('editor.destination_url')}
          </Text>
          <View style={styles.urlInlineActions}>
            {urlCleanResult.removedCount > 0 ? (
              <Pressable
                hitSlop={8}
                onPress={() => {
                  editor.patchFields({ url: urlCleanResult.cleanedUrl })
                  showToast(
                    t('editor.stripped_toast', {
                      count: urlCleanResult.removedCount,
                    }),
                  )
                }}
                style={[styles.inlineBtn, { backgroundColor: colors.surfaceMuted }]}
              >
                <Sparkles color={colors.fg} size={12} strokeWidth={2.2} />
                <Text style={[styles.inlineBtnText, { color: colors.fg }]}>
                  {t('editor.strip_count', {
                    count: urlCleanResult.removedCount,
                  })}
                </Text>
              </Pressable>
            ) : null}
            {editor.fields.url.length > 0 ? (
              <Pressable
                hitSlop={8}
                onPress={() => {
                  editor.patchFields({ url: '' })
                  editor.clearErrorKind('url')
                }}
                style={[styles.inlineBtn, { backgroundColor: colors.surfaceMuted }]}
              >
                <X color={colors.muted} size={12} strokeWidth={2.3} />
                <Text style={[styles.inlineBtnText, { color: colors.muted }]}>
                  {t('common.clear')}
                </Text>
              </Pressable>
            ) : (
              <Pressable
                hitSlop={8}
                onPress={handlePasteUrl}
                style={[styles.inlineBtn, { backgroundColor: colors.surfaceMuted }]}
              >
                <ClipboardPaste color={colors.fg} size={12} strokeWidth={2.2} />
                <Text style={[styles.inlineBtnText, { color: colors.fg }]}>
                  {t('common.paste')}
                </Text>
              </Pressable>
            )}
          </View>
        </View>

        <TextInput
          autoCapitalize="none"
          autoComplete="url"
          autoCorrect={false}
          keyboardType="url"
          onChangeText={(url) => {
            editor.patchFields({ url })
            editor.clearErrorKind('url')
          }}
          onSubmitEditing={() => {
            if (!editor.isEditing) slugRef.current?.focus()
          }}
          placeholder={t('editor.destination_placeholder')}
          placeholderTextColor={colors.subtle}
          returnKeyType={editor.isEditing ? 'done' : 'next'}
          style={[styles.urlInput, { color: colors.fg }]}
          value={editor.fields.url}
        />

        {duplicateLink && duplicateShortUrl ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => navigateToLinkDetailFromModal(duplicateLink)}
            style={({ pressed }) => [
              styles.duplicateBanner,
              {
                backgroundColor: colors.surfaceMuted,
                borderColor: colors.border,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <Text numberOfLines={1} style={[styles.duplicateText, { color: colors.muted }]}>
              {t('editor.already_shortened', {
                url: displayShortURL(duplicateShortUrl),
              })}
            </Text>
            <ArrowUpRight color={colors.muted} size={13} strokeWidth={2.2} />
          </Pressable>
        ) : null}

        {instanceConfig?.previewMode ? (
          <Text style={[styles.previewHint, { color: colors.muted }]}>
            {t('editor.preview_mode_hint')}
          </Text>
        ) : null}
      </View>

      <Hairline insetLeft={BKLIT_SPACING.cardPad} />

      <View style={editorFieldStyles.stackedField}>
        <View style={styles.labelRow}>
          <Text style={[editorFieldStyles.fieldLabel, { color: colors.muted }]}>
            {t('editor.short_link')}
          </Text>
          {editor.isEditing ? (
            <View style={styles.lockedBadge}>
              <Lock color={colors.subtle} size={11} strokeWidth={2.2} />
              <Text style={[styles.lockedText, { color: colors.subtle }]}>
                {t('editor.slug_fixed')}
              </Text>
            </View>
          ) : null}
        </View>

        <View
          style={[
            styles.slugBox,
            {
              backgroundColor: colors.surfaceMuted,
              borderColor: colors.border,
            },
          ]}
        >
          <Text
            ellipsizeMode="middle"
            numberOfLines={1}
            style={[styles.slugPrefix, { color: colors.muted }]}
          >
            {activeHostDisplay ? `${activeHostDisplay}/` : '/'}
          </Text>
          <TextInput
            autoCapitalize="none"
            autoCorrect={false}
            editable={!editor.isEditing}
            onChangeText={(slug) => {
              editor.patchFields({ slug })
              editor.clearErrorKind('slug')
            }}
            placeholder={t('editor.slug_placeholder')}
            placeholderTextColor={colors.subtle}
            ref={slugRef}
            returnKeyType="done"
            style={[styles.slugInput, { color: editor.isEditing ? colors.muted : colors.fg }]}
            value={editor.fields.slug}
          />
        </View>

        {!editor.isEditing ? (
          <View style={styles.slugActionRow}>
            <Pressable
              accessibilityLabel={t('editor.random_slug_a11y')}
              onPress={editor.randomizeSlug}
              style={({ pressed }) => [
                styles.slugActionBtn,
                {
                  backgroundColor: colors.surfaceMuted,
                  borderColor: colors.border,
                  opacity: pressed ? 0.72 : 1,
                },
              ]}
            >
              <Dices color={colors.fg} size={15} strokeWidth={2} />
              <Text style={[styles.slugActionLabel, { color: colors.fg }]}>
                {t('editor.random_slug')}
              </Text>
            </Pressable>

            <Pressable
              accessibilityLabel={t('editor.ai_suggest_a11y')}
              disabled={busy !== 'idle'}
              onPress={editor.suggestAiSlug}
              style={({ pressed }) => [
                styles.slugActionBtn,
                {
                  backgroundColor: colors.surfaceMuted,
                  borderColor: colors.border,
                  opacity: busy !== 'idle' ? 0.5 : pressed ? 0.72 : 1,
                },
              ]}
            >
              {busy === 'aiSlug' ? (
                <ActivityIndicator color={colors.fg} size="small" />
              ) : (
                <Sparkles color={colors.fg} size={15} strokeWidth={2} />
              )}
              <Text style={[styles.slugActionLabel, { color: colors.fg }]}>
                {t('editor.ai_suggest')}
              </Text>
            </Pressable>
          </View>
        ) : null}
      </View>
      {domainOptions.length > 0 ? (
        <>
          <Hairline insetLeft={BKLIT_SPACING.cardPad} />
          <ActionRow
            title={t('detail.domain')}
            trailing={
              <Text
                ellipsizeMode="middle"
                numberOfLines={1}
                style={{ color: colors.muted, flexShrink: 1 }}
              >
                {editor.fields.domain || t('links.all_domains')}
              </Text>
            }
            showChevron
            onPress={() => setDomainOpen(true)}
          />
          <BottomSheet
            visible={domainOpen}
            title={t('detail.domain')}
            onClose={() => setDomainOpen(false)}
          >
            {['', ...domainOptions].map((domain) => (
              <ActionRow
                key={domain}
                title={domain || t('links.all_domains')}
                trailing={
                  domain === editor.fields.domain ? <Check color={colors.fg} size={18} /> : null
                }
                onPress={() => {
                  editor.patchFields({ domain })
                  setDomainOpen(false)
                }}
              />
            ))}
          </BottomSheet>
        </>
      ) : null}
    </BklitCard>
  )
}

export function LinkAddressSkeleton() {
  const { instanceConfig } = useSession()
  return (
    <BklitCard>
      <View style={editorFieldStyles.stackedField}>
        <View style={styles.labelRow}>
          <SkeletonBox height={12} width="38%" />
          <SkeletonBox height={22} radius={11} width={64} />
        </View>
        <View style={styles.urlPlaceholder}>
          <SkeletonBox height={16} width="84%" />
        </View>
      </View>
      <Hairline insetLeft={BKLIT_SPACING.cardPad} />
      <View style={editorFieldStyles.stackedField}>
        <View style={styles.labelRow}>
          <SkeletonBox height={12} width="30%" />
          <SkeletonBox height={12} width={72} />
        </View>
        <SkeletonBox height={44} radius={12} width="100%" />
      </View>
      {instanceConfig?.domains.length ? (
        <>
          <Hairline insetLeft={BKLIT_SPACING.cardPad} />
          <View style={editorFieldStyles.placeholderRow}>
            <SkeletonBox height={16} width="25%" />
            <SkeletonBox height={16} width="40%" />
          </View>
        </>
      ) : null}
    </BklitCard>
  )
}

const styles = StyleSheet.create({
  urlPlaceholder: { height: 36, justifyContent: 'center' },
  labelRow: {
    minHeight: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  urlInlineActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  inlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: BKLIT_RADIUS.pill,
  },
  inlineBtnText: {
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  lockedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  lockedText: {
    fontSize: 11,
    fontWeight: '500',
  },
  urlInput: {
    fontFamily: MONO_FONT,
    fontSize: 14,
    minHeight: 36,
    paddingVertical: 4,
  },
  duplicateBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: BKLIT_RADIUS.chip,
    borderWidth: StyleSheet.hairlineWidth,
  },
  duplicateText: {
    flex: 1,
    fontSize: 12,
  },
  previewHint: {
    fontSize: 12,
    lineHeight: 17,
  },
  slugBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    minHeight: 44,
    borderRadius: BKLIT_RADIUS.control,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  slugPrefix: {
    fontFamily: MONO_FONT,
    fontSize: 13,
    maxWidth: '48%',
  },
  slugInput: {
    flex: 1,
    fontFamily: MONO_FONT,
    fontSize: 14,
    fontWeight: '600',
    paddingVertical: 6,
  },
  slugActionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  slugActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    minHeight: 40,
    borderRadius: BKLIT_RADIUS.control,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  slugActionLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
})
