import { router, Stack, useLocalSearchParams } from 'expo-router'
import { Link2 } from 'lucide-react-native'
import { useCallback, useEffect } from 'react'
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  View,
} from 'react-native'

import { LinkEditorForm } from '@/components/links/link-editor-form'
import { LinkEditorHeader } from '@/components/links/link-editor-header'
import { LinkEditorSuccess } from '@/components/links/link-editor-success'
import { EmptyState, ModalSheetContainer, useToast } from '@/components/ui'
import { buildShortURL } from '@/lib/formatters'
import { useI18n } from '@/lib/i18n/provider'
import { useLinkEditor } from '@/lib/links/use-link-editor'
import { useSession } from '@/lib/session/provider'
import { useAdaptiveLayout } from '@/lib/theme/layout'
import { useAppTheme } from '@/lib/theme/provider'

export default function LinkEditorScreen() {
  return (
    <ModalSheetContainer>
      <LinkEditorContent />
    </ModalSheetContainer>
  )
}

function LinkEditorContent() {
  const { id, slug, prefillUrl, source } = useLocalSearchParams<{
    id?: string
    slug?: string
    prefillUrl?: string
    source?: string
  }>()

  const { colors } = useAppTheme()
  const { t } = useI18n()
  const layout = useAdaptiveLayout()
  const { serverURL } = useSession()
  const toast = useToast()

  const editor = useLinkEditor({
    id,
    slug,
    prefillUrl,
    onEdited: () => router.back(),
    onToast: toast.show,
  })

  const handleDismissCreated = useCallback(() => {
    router.back()
  }, [])

  const isSaving = editor.phase.status === 'editing' && editor.phase.busy === 'saving'

  const handleClose = useCallback(() => {
    if (isSaving) return
    if (editor.phase.status === 'editing' && editor.dirty) {
      Alert.alert(t('editor.discard_title'), t('editor.discard_message'), [
        { text: t('editor.keep_editing'), style: 'cancel' },
        {
          text: t('editor.discard'),
          style: 'destructive',
          onPress: () => router.back(),
        },
      ])
      return
    }
    router.back()
  }, [editor.dirty, editor.phase.status, isSaving, t])

  // Intercept Android hardware/gesture back so unsaved edits or in-flight saves aren't silently dropped.
  useEffect(() => {
    if (Platform.OS !== 'android') return
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (editor.phase.status !== 'editing') return false
      if (isSaving) return true
      if (!editor.dirty) return false
      handleClose()
      return true
    })
    return () => sub.remove()
  }, [editor.dirty, editor.phase.status, handleClose, isSaving])

  if (editor.phase.status === 'created') {
    const created = editor.phase.link
    return (
      <>
        <Stack.Screen options={{ gestureEnabled: true }} />
        {Platform.OS === 'ios' ? (
          <>
            <Stack.Title>{t('editor.created_title')}</Stack.Title>
            <Stack.Toolbar placement="left">
              <Stack.Toolbar.Button
                accessibilityLabel={t('common.close')}
                icon="xmark"
                onPress={handleDismissCreated}
              >
                {t('common.close')}
              </Stack.Toolbar.Button>
            </Stack.Toolbar>
          </>
        ) : null}
        <LinkEditorSuccess
          link={created}
          onCreateAnother={editor.resetForNew}
          shortURL={buildShortURL(serverURL, created.slug, created.domain)}
        />
      </>
    )
  }

  const busy = editor.phase.status === 'editing' ? editor.phase.busy : 'idle'
  const error = editor.phase.status === 'editing' ? editor.phase.error : null
  const canSave =
    editor.phase.status === 'editing' && editor.fields.url.trim().length > 0 && busy === 'idle'

  const formBody = <LinkEditorForm busy={busy} editor={editor} error={error} />

  return (
    <>
      <LinkEditorHeader
        canSave={canSave}
        dirty={editor.dirty}
        isEditing={editor.isEditing}
        onClose={handleClose}
        onSave={editor.save}
        saving={isSaving}
        source={source}
      />

      {editor.phase.status === 'loading' ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator color={colors.muted} size="small" />
        </View>
      ) : editor.phase.status === 'loadError' ? (
        <View
          style={[
            styles.loadingWrap,
            {
              paddingLeft: layout.paddingLeft,
              paddingRight: layout.paddingRight,
            },
          ]}
        >
          <EmptyState
            actionLabel={t('common.close')}
            description={t('editor.load_failed_desc')}
            icon={<Link2 color={colors.muted} size={22} strokeWidth={1.8} />}
            onAction={() => router.back()}
            title={t('detail.unavailable_title')}
          />
        </View>
      ) : Platform.OS === 'ios' ? (
        formBody
      ) : (
        <KeyboardAvoidingView behavior="height" keyboardVerticalOffset={60} style={styles.flex}>
          {formBody}
        </KeyboardAvoidingView>
      )}
    </>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
