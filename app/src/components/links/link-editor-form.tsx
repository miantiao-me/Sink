import { X } from 'lucide-react-native'
import { useState } from 'react'
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'

import { BklitCard, Hairline, SectionLabel, SkeletonBox } from '@/components/ui'
import type { LinkEditorFields } from '@/lib/api/payload'
import { useI18n } from '@/lib/i18n/provider'
import { useLinksStore } from '@/lib/links/provider'
import type { EditorBusyTask, EditorFieldError, useLinkEditor } from '@/lib/links/use-link-editor'
import { useAdaptiveLayout } from '@/lib/theme/layout'
import { useAppTheme } from '@/lib/theme/provider'
import { BKLIT_RADIUS, BKLIT_SPACING } from '@/lib/theme/tokens'

import { AdvancedFields, type AdvancedGroup } from './advanced-fields'
import { ExpirationGroup } from './advanced/expiration-group'
import { PasswordGroup } from './advanced/password-group'
import { LinkAddressFields, LinkAddressSkeleton } from './link-address-fields'
import { editorFieldStyles } from './link-editor-field-styles'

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
  const { tags: existingTags } = useLinksStore()
  const addressError = error?.kind === 'url' || error?.kind === 'slug' ? error : null
  const forceOpenGroup: AdvancedGroup | null =
    error?.kind === 'og' || error?.kind === 'redirects' ? error.kind : null

  const [mountNow] = useState(() => new Date())
  const suggestedTags = existingTags
    .map((item) => item.name)
    .filter((name) => !editor.fields.tags.includes(name))
    .slice(0, 8)

  const handleAdvancedChange = (patch: Partial<LinkEditorFields>) => {
    editor.patchFields(patch)
    if (
      'duration' in patch ||
      patch.expirationDate !== undefined ||
      patch.hasExpiration !== undefined
    ) {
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
      <LinkAddressFields busy={busy} editor={editor} hasError={Boolean(addressError)} />

      {addressError ? (
        <Text style={[styles.inlineError, { color: colors.negative }]}>{addressError.message}</Text>
      ) : null}

      <BklitCard>
        <ExpirationGroup
          fields={editor.fields}
          mountNow={mountNow}
          onChange={handleAdvancedChange}
        />
        <Hairline />
        <PasswordGroup
          hadStoredPassword={Boolean(editor.existing?.password)}
          hasPassword={editor.fields.hasPassword}
          isEditing={editor.isEditing}
          onChange={handleAdvancedChange}
          passwordInput={editor.fields.passwordInput}
        />
      </BklitCard>
      <View>
        <SectionLabel>{t('editor.organization')}</SectionLabel>
        <BklitCard>
          <View style={editorFieldStyles.stackedField}>
            <Text style={[editorFieldStyles.fieldLabel, { color: colors.muted }]}>
              {t('editor.comment')}
            </Text>
            <TextInput
              onChangeText={(comment) => editor.patchFields({ comment })}
              placeholder={t('editor.comment_placeholder')}
              placeholderTextColor={colors.subtle}
              style={[styles.plainInput, { color: colors.fg }]}
              value={editor.fields.comment}
            />
          </View>

          <Hairline insetLeft={BKLIT_SPACING.cardPad} />

          <View style={editorFieldStyles.stackedField}>
            <Text style={[editorFieldStyles.fieldLabel, { color: colors.muted }]}>
              {t('editor.tags')}
            </Text>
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
        onChange={handleAdvancedChange}
        onSuggestAiOg={editor.suggestAiOg}
        onUploadFavicon={() => editor.uploadMedia('favicon')}
        onUploadImage={() => editor.uploadMedia('image')}
      />

      {error && !addressError && error.kind !== 'tag' ? (
        <Text style={[styles.inlineError, { color: colors.negative }]}>{error.message}</Text>
      ) : null}
    </>
  )
}

function LinkEditorSkeleton() {
  const { tags } = useLinksStore()
  const { t } = useI18n()
  return (
    <>
      <LinkAddressSkeleton />
      <BklitCard>
        <View style={editorFieldStyles.placeholderRow}>
          <SkeletonBox height={18} width={112} />
        </View>
        <Hairline />
        <View style={editorFieldStyles.placeholderRow}>
          <SkeletonBox height={18} width={112} />
        </View>
      </BklitCard>
      <View>
        <SectionLabel>{t('editor.organization')}</SectionLabel>
        <BklitCard>
          {['comment', 'tags'].map((field) => (
            <View key={field}>
              {field === 'tags' && <Hairline insetLeft={BKLIT_SPACING.cardPad} />}
              <View style={editorFieldStyles.stackedField}>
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
          {Array.from({ length: 4 }, (_, index) => (
            <View key={index}>
              {index > 0 && <Hairline />}
              <View style={[editorFieldStyles.placeholderRow, styles.optionRow]}>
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
  flex: { flex: 1 },
  scrollContent: {
    paddingTop: 16,
    gap: 16,
  },
  optionRow: { height: 52 },
  optionPlaceholder: { flexDirection: 'row', gap: 12, alignItems: 'center' },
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
