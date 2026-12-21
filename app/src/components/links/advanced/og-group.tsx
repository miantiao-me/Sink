import { Image } from 'expo-image'
import { ImagePlus, Sparkles } from 'lucide-react-native'
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'

import { Hairline } from '@/components/ui'
import type { LinkEditorFields } from '@/lib/api/payload'
import { resolveAssetURL } from '@/lib/formatters'
import { useI18n } from '@/lib/i18n/provider'
import type { EditorBusyTask } from '@/lib/links/use-link-editor'
import { useSession } from '@/lib/session/provider'
import { useAppTheme } from '@/lib/theme/provider'
import { BKLIT_RADIUS, BKLIT_SPACING } from '@/lib/theme/tokens'

import { advancedStyles } from './accordion-section'

interface OgGroupProps {
  title: string
  description: string
  image: string
  favicon: string
  busy: EditorBusyTask
  onChange: (patch: Partial<LinkEditorFields>) => void
  onSuggestAiOg: () => void
  onUploadImage: () => void
  onUploadFavicon: () => void
}

export function OgGroup({
  title,
  description,
  image,
  favicon,
  busy,
  onChange,
  onSuggestAiOg,
  onUploadImage,
  onUploadFavicon,
}: OgGroupProps) {
  const { colors, chartTheme } = useAppTheme()
  const { t } = useI18n()
  const { serverURL } = useSession()

  const resolvedOgImage = resolveAssetURL(serverURL, image)
  const resolvedFavicon = resolveAssetURL(serverURL, favicon)

  return (
    <View style={advancedStyles.groupBody}>
      <View style={styles.ogToolbar}>
        <Pressable
          disabled={busy !== 'idle'}
          onPress={onSuggestAiOg}
          style={({ pressed }) => [
            styles.toolPill,
            {
              backgroundColor: colors.surfaceMuted,
              borderColor: colors.border,
              opacity: busy !== 'idle' ? 0.5 : pressed ? 0.72 : 1,
            },
          ]}
        >
          {busy === 'aiOg' ? (
            <ActivityIndicator color={chartTheme.linePrimary} size="small" />
          ) : (
            <Sparkles color={chartTheme.linePrimary} size={14} strokeWidth={2} />
          )}
          <Text style={[styles.toolPillText, { color: colors.fg }]}>
            {t('editor.ai_generate_meta')}
          </Text>
        </Pressable>
      </View>

      <View style={advancedStyles.stackedInput}>
        <Text style={[advancedStyles.subFieldLabel, { color: colors.muted }]}>
          {t('editor.field_title')}
        </Text>
        <TextInput
          onChangeText={(val) => onChange({ title: val })}
          placeholder={t('editor.field_title_placeholder')}
          placeholderTextColor={colors.subtle}
          style={[advancedStyles.input, { color: colors.fg }]}
          value={title}
        />
      </View>
      <Hairline />

      <View style={advancedStyles.stackedInput}>
        <Text style={[advancedStyles.subFieldLabel, { color: colors.muted }]}>
          {t('editor.field_description')}
        </Text>
        <TextInput
          multiline
          onChangeText={(val) => onChange({ description: val })}
          placeholder={t('editor.field_description_placeholder')}
          placeholderTextColor={colors.subtle}
          style={[advancedStyles.input, styles.multiline, { color: colors.fg }]}
          value={description}
        />
      </View>
      <Hairline />

      <View style={advancedStyles.stackedInput}>
        <View style={advancedStyles.labelWithAction}>
          <Text style={[advancedStyles.subFieldLabel, { color: colors.muted }]}>
            {t('editor.cover_image')}
          </Text>
          <Pressable
            disabled={busy !== 'idle'}
            hitSlop={6}
            onPress={onUploadImage}
            style={({ pressed }) => [
              advancedStyles.uploadBtn,
              {
                backgroundColor: colors.surfaceMuted,
                opacity: busy !== 'idle' ? 0.5 : pressed ? 0.7 : 1,
              },
            ]}
          >
            {busy === 'uploadImage' ? (
              <ActivityIndicator color={colors.fg} size="small" />
            ) : (
              <>
                <ImagePlus color={colors.fg} size={13} strokeWidth={2} />
                <Text style={[advancedStyles.uploadLabel, { color: colors.fg }]}>
                  {t('editor.upload')}
                </Text>
              </>
            )}
          </Pressable>
        </View>
        <TextInput
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          onChangeText={(val) => onChange({ image: val })}
          placeholder="https://example.com/og.png"
          placeholderTextColor={colors.subtle}
          style={[advancedStyles.input, advancedStyles.mono, { color: colors.fg }]}
          value={image}
        />
        {resolvedOgImage ? (
          <Image
            contentFit="cover"
            source={{ uri: resolvedOgImage }}
            style={[
              styles.ogThumb,
              {
                backgroundColor: colors.surfaceMuted,
                borderColor: colors.border,
              },
            ]}
          />
        ) : null}
      </View>
      <Hairline />

      <View style={advancedStyles.stackedInput}>
        <View style={advancedStyles.labelWithAction}>
          <Text style={[advancedStyles.subFieldLabel, { color: colors.muted }]}>
            {t('editor.custom_favicon')}
          </Text>
          <Pressable
            disabled={busy !== 'idle'}
            hitSlop={6}
            onPress={onUploadFavicon}
            style={({ pressed }) => [
              advancedStyles.uploadBtn,
              {
                backgroundColor: colors.surfaceMuted,
                opacity: busy !== 'idle' ? 0.5 : pressed ? 0.7 : 1,
              },
            ]}
          >
            {busy === 'uploadFavicon' ? (
              <ActivityIndicator color={colors.fg} size="small" />
            ) : (
              <>
                <ImagePlus color={colors.fg} size={13} strokeWidth={2} />
                <Text style={[advancedStyles.uploadLabel, { color: colors.fg }]}>
                  {t('editor.upload')}
                </Text>
              </>
            )}
          </Pressable>
        </View>
        <View style={styles.faviconInputRow}>
          {resolvedFavicon ? (
            <Image
              contentFit="contain"
              source={{ uri: resolvedFavicon }}
              style={[
                styles.faviconThumb,
                {
                  backgroundColor: colors.surfaceMuted,
                  borderColor: colors.border,
                },
              ]}
            />
          ) : null}
          <TextInput
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            onChangeText={(val) => onChange({ favicon: val })}
            placeholder="https://example.com/icon.png"
            placeholderTextColor={colors.subtle}
            style={[
              advancedStyles.input,
              advancedStyles.mono,
              advancedStyles.flex1,
              { color: colors.fg },
            ]}
            value={favicon}
          />
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  ogToolbar: {
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingTop: 4,
    paddingBottom: 6,
  },
  toolPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    minHeight: 38,
    borderRadius: BKLIT_RADIUS.control,
    borderWidth: StyleSheet.hairlineWidth,
  },
  toolPillText: {
    fontSize: 13,
    fontWeight: '600',
  },
  multiline: { minHeight: 52, maxHeight: 110, textAlignVertical: 'top' },
  ogThumb: {
    width: '100%',
    aspectRatio: 1.91,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 6,
  },
  faviconInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  faviconThumb: {
    width: 28,
    height: 28,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
})
