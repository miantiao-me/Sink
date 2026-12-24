import * as Clipboard from 'expo-clipboard'
import { ArrowUpRight, Check, ClipboardPaste, Dices, Lock, Sparkles, X } from 'lucide-react-native'
import { type ComponentRef, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'

import {
  BklitCard,
  ActionRow,
  BottomSheet,
  Hairline,
  MONO_FONT,
  SectionLabel,
  SkeletonBox,
  showToast,
} from '@/components/ui'
import type { LinkEditorFields } from '@/lib/api/payload'
import { buildShortURL, displayShortURL, extractFirstURL } from '@/lib/formatters'
import { useI18n } from '@/lib/i18n/provider'
import { navigateToLinkDetailFromModal } from '@/lib/links/actions'
import { useLinksStore } from '@/lib/links/provider'
import { stripTrackingParams } from '@/lib/links/url-params'
import type { EditorBusyTask, EditorFieldError, useLinkEditor } from '@/lib/links/use-link-editor'
import { useSession } from '@/lib/session/provider'
import { useAdaptiveLayout } from '@/lib/theme/layout'
import { useAppTheme } from '@/lib/theme/provider'
import { BKLIT_RADIUS, BKLIT_SPACING } from '@/lib/theme/tokens'

import { AdvancedFields, type AdvancedGroup } from './advanced-fields'

interface LinkEditorFormProps {
  editor: ReturnType<typeof useLinkEditor>
  busy: EditorBusyTask
  error: EditorFieldError | null
}

export function LinkEditorForm(props: LinkEditorFormProps) {
  const layout = useAdaptiveLayout()
  const loading = props.editor.phase.status === 'loading'
  return (
    <ScrollView
      automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
      contentContainerStyle={[
        styles.scrollContent,
        {
          paddingLeft: layout.paddingLeft,
          paddingRight: layout.paddingRight,
          paddingBottom: Platform.OS === 'ios' ? 16 : 24,
        },
      ]}
      contentInsetAdjustmentBehavior="automatic"
      keyboardDismissMode="interactive"
      keyboardShouldPersistTaps="handled"
      scrollEnabled={!loading}
      showsVerticalScrollIndicator={false}
      style={styles.flex}
    >
      {loading ? <LinkEditorSkeleton /> : <EditorFields {...props} />}
    </ScrollView>
  )
}

function EditorFields({ editor, busy, error }: LinkEditorFormProps) {
  const { colors } = useAppTheme()
  const { t } = useI18n()
  const { serverURL, serverDisplay, instanceConfig } = useSession()
  const { tags: existingTags } = useLinksStore()
  const slugRef = useRef<ComponentRef<typeof TextInput>>(null)
  const [domainOpen, setDomainOpen] = useState(false)

  const domains = instanceConfig?.domains ?? []
  const existingDomain = editor.existing?.domain
  const domainOptions =
    existingDomain && !domains.includes(existingDomain) ? [existingDomain, ...domains] : domains

  const urlCleanResult = useMemo(() => stripTrackingParams(editor.fields.url), [editor.fields.url])

  const aiSlugLoading = busy === 'aiSlug'
  const hasPrimaryError = error?.kind === 'url' || error?.kind === 'slug'
  const forceOpenGroup: AdvancedGroup | null =
    error?.kind === 'expiration' ||
    error?.kind === 'password' ||
    error?.kind === 'og' ||
    error?.kind === 'redirects'
      ? error.kind
      : null

  const suggestedTags = existingTags
    .map((item) => item.name)
    .filter((name) => !editor.fields.tags.includes(name))
    .slice(0, 8)

  const activeHostDisplay = editor.fields.domain.trim() || serverDisplay
  const duplicateShortUrl = editor.duplicateLink
    ? buildShortURL(serverURL, editor.duplicateLink.slug, editor.duplicateLink.domain)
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

  const handleAdvancedChange = (patch: Partial<LinkEditorFields>) => {
    editor.patchFields(patch)
    if (patch.expirationDate !== undefined || patch.hasExpiration !== undefined) {
      editor.clearErrorKind('expiration')
    }
    if (patch.hasPassword !== undefined || patch.passwordInput !== undefined) {
      editor.clearErrorKind('password')
    }
    if (
      patch.title !== undefined ||
      patch.description !== undefined ||
      patch.image !== undefined ||
      patch.favicon !== undefined
    ) {
      editor.clearErrorKind('og')
    }
    if (patch.apple !== undefined || patch.google !== undefined || patch.geoEntries !== undefined) {
      editor.clearErrorKind('redirects')
    }
  }

  return (
    <>
      <BklitCard dangerBorder={hasPrimaryError}>
        <View style={styles.stackedField}>
          <View style={styles.labelRow}>
            <Text style={[styles.fieldLabel, { color: colors.muted }]}>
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

          {editor.duplicateLink && duplicateShortUrl ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => navigateToLinkDetailFromModal(editor.duplicateLink!)}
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

        <View style={styles.stackedField}>
          <View style={styles.labelRow}>
            <Text style={[styles.fieldLabel, { color: colors.muted }]}>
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
                {aiSlugLoading ? (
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

      {error && (error.kind === 'url' || error.kind === 'slug') ? (
        <Text style={[styles.inlineError, { color: colors.negative }]}>{error.message}</Text>
      ) : null}

      <View>
        <SectionLabel>{t('editor.organization')}</SectionLabel>
        <BklitCard>
          <View style={styles.stackedField}>
            <Text style={[styles.fieldLabel, { color: colors.muted }]}>{t('editor.comment')}</Text>
            <TextInput
              onChangeText={(comment) => editor.patchFields({ comment })}
              placeholder={t('editor.comment_placeholder')}
              placeholderTextColor={colors.subtle}
              style={[styles.plainInput, { color: colors.fg }]}
              value={editor.fields.comment}
            />
          </View>

          <Hairline insetLeft={BKLIT_SPACING.cardPad} />

          <View style={styles.stackedField}>
            <Text style={[styles.fieldLabel, { color: colors.muted }]}>{t('editor.tags')}</Text>
            {editor.fields.tags.length > 0 ? (
              <View style={styles.tagsWrap}>
                {editor.fields.tags.map((tag) => (
                  <Pressable
                    key={tag}
                    onPress={() => editor.removeTag(tag)}
                    style={[
                      styles.tagPill,
                      {
                        backgroundColor: colors.primary,
                        borderColor: colors.primary,
                      },
                    ]}
                  >
                    <Text style={[styles.tagText, { color: colors.primaryFg }]}>#{tag}</Text>
                    <X color={colors.primaryFg} size={12} strokeWidth={2.4} />
                  </Pressable>
                ))}
              </View>
            ) : null}

            <TextInput
              autoCapitalize="none"
              autoCorrect={false}
              onChangeText={(text) => {
                if (/[,\s]/.test(text)) {
                  editor.addTag(text)
                } else {
                  editor.setTagDraft(text)
                  editor.clearErrorKind('tag')
                }
              }}
              onSubmitEditing={() => editor.addTag()}
              placeholder={t('editor.tags_placeholder')}
              placeholderTextColor={colors.subtle}
              returnKeyType="done"
              style={[styles.plainInput, { color: colors.fg }]}
              value={editor.tagDraft}
            />

            {suggestedTags.length > 0 ? (
              <ScrollView
                contentContainerStyle={styles.suggestedRow}
                horizontal
                showsHorizontalScrollIndicator={false}
              >
                {suggestedTags.map((tag) => (
                  <Pressable
                    key={tag}
                    onPress={() => editor.addTag(tag)}
                    style={[
                      styles.suggestChip,
                      {
                        backgroundColor: colors.surfaceMuted,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <Text style={[styles.suggestText, { color: colors.muted }]}>+#{tag}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}
          </View>
        </BklitCard>
      </View>

      {error?.kind === 'tag' ? (
        <Text style={[styles.inlineError, { color: colors.negative }]}>{error.message}</Text>
      ) : null}

      <AdvancedFields
        busy={busy}
        fields={editor.fields}
        forceOpenGroup={forceOpenGroup}
        hadStoredPassword={Boolean(
          editor.existing?.password && editor.existing.password.length > 0,
        )}
        isEditing={editor.isEditing}
        onChange={handleAdvancedChange}
        onSuggestAiOg={editor.suggestAiOg}
        onUploadFavicon={() => editor.uploadMedia('favicon')}
        onUploadImage={() => editor.uploadMedia('image')}
      />

      {error && error.kind !== 'url' && error.kind !== 'slug' && error.kind !== 'tag' ? (
        <Text style={[styles.inlineError, { color: colors.negative }]}>{error.message}</Text>
      ) : null}
    </>
  )
}

function LinkEditorSkeleton() {
  const { instanceConfig } = useSession()
  const { tags } = useLinksStore()
  const { t } = useI18n()
  return (
    <>
      <BklitCard>
        <View style={styles.stackedField}>
          <View style={styles.labelRow}>
            <SkeletonBox height={12} width="38%" />
            <SkeletonBox height={22} radius={11} width={64} />
          </View>
          <View style={styles.urlPlaceholder}>
            <SkeletonBox height={16} width="84%" />
          </View>
        </View>
        <Hairline insetLeft={BKLIT_SPACING.cardPad} />
        <View style={styles.stackedField}>
          <View style={styles.labelRow}>
            <SkeletonBox height={12} width="30%" />
            <SkeletonBox height={12} width={72} />
          </View>
          <SkeletonBox height={44} radius={12} width="100%" />
        </View>
        {instanceConfig?.domains.length ? (
          <>
            <Hairline insetLeft={BKLIT_SPACING.cardPad} />
            <View style={styles.placeholderRow}>
              <SkeletonBox height={16} width="25%" />
              <SkeletonBox height={16} width="40%" />
            </View>
          </>
        ) : null}
      </BklitCard>
      <View>
        <SectionLabel>{t('editor.organization')}</SectionLabel>
        <BklitCard>
          {['comment', 'tags'].map((field) => (
            <View key={field}>
              {field === 'tags' && <Hairline insetLeft={BKLIT_SPACING.cardPad} />}
              <View style={styles.stackedField}>
                <SkeletonBox height={16} width={72} />
                <SkeletonBox height={28} width={field === 'tags' ? '38%' : '72%'} />
                {field === 'tags' && tags.length > 0 ? (
                  <View style={styles.suggestedRow}>
                    {tags.slice(0, 3).map(({ name }) => (
                      <SkeletonBox key={name} height={26} radius={13} width={64} />
                    ))}
                  </View>
                ) : null}
              </View>
            </View>
          ))}
        </BklitCard>
      </View>
      <View>
        <SectionLabel>{t('editor.options')}</SectionLabel>
        <BklitCard>
          {Array.from({ length: 6 }, (_, index) => (
            <View key={index}>
              {index > 0 && <Hairline />}
              <View style={[styles.placeholderRow, styles.optionRow]}>
                <View style={styles.optionPlaceholder}>
                  <SkeletonBox height={22} width={22} />
                  <SkeletonBox height={14} width={96} />
                </View>
                <SkeletonBox height={14} width={52} />
              </View>
            </View>
          ))}
        </BklitCard>
      </View>
    </>
  )
}

const styles = StyleSheet.create({
  urlPlaceholder: { height: 36, justifyContent: 'center' },
  flex: { flex: 1 },
  scrollContent: {
    paddingTop: 16,
    gap: 16,
  },
  stackedField: {
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingVertical: 12,
    gap: 8,
  },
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
  fieldLabel: {
    lineHeight: 16,
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.2,
    textTransform: 'uppercase',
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
  optionRow: { height: 52 },
  optionPlaceholder: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  placeholderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: BKLIT_SPACING.cardPad,
    height: 50,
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
  plainInput: {
    minHeight: 28,
    fontSize: 15,
    paddingVertical: 3,
  },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  tagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: BKLIT_RADIUS.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tagText: { fontSize: 12, fontWeight: '600' },
  suggestedRow: {
    flexDirection: 'row',
    gap: 6,
    paddingTop: 2,
  },
  suggestChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: BKLIT_RADIUS.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  suggestText: {
    fontSize: 12,
    fontWeight: '500',
  },
  inlineError: { fontSize: 13, paddingHorizontal: 6, lineHeight: 18 },
})
