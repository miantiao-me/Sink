import { Stack } from 'expo-router'
import { Platform } from 'react-native'

import { ModalSheetHeader } from '@/components/ui'
import { useI18n } from '@/lib/i18n/provider'

interface LinkEditorHeaderProps {
  isEditing: boolean
  saving: boolean
  canSave: boolean
  dirty: boolean
  source?: string
  onClose: () => void
  onSave: () => void
}

export function LinkEditorHeader({
  isEditing,
  saving,
  canSave,
  dirty,
  source,
  onClose,
  onSave,
}: LinkEditorHeaderProps) {
  const { t } = useI18n()

  return (
    <>
      <Stack.Screen options={{ gestureEnabled: !dirty && !saving }} />

      {Platform.OS === 'ios' ? (
        <>
          <Stack.Title>
            {saving
              ? isEditing
                ? t('common.saving')
                : t('common.creating')
              : isEditing
                ? t('editor.edit_title')
                : t('editor.new_title')}
          </Stack.Title>
          <Stack.Toolbar placement="left">
            <Stack.Toolbar.Button
              accessibilityLabel={t('common.close')}
              disabled={saving}
              icon="xmark"
              onPress={onClose}
            >
              {t('common.close')}
            </Stack.Toolbar.Button>
          </Stack.Toolbar>
          <Stack.Toolbar placement="right">
            <Stack.Toolbar.Button
              accessibilityLabel={isEditing ? t('editor.save_a11y') : t('editor.create_a11y')}
              disabled={!canSave}
              icon="checkmark"
              onPress={onSave}
              variant="prominent"
            >
              {isEditing ? t('common.save') : t('common.create')}
            </Stack.Toolbar.Button>
          </Stack.Toolbar>
        </>
      ) : (
        <ModalSheetHeader
          closeDisabled={saving}
          onClose={onClose}
          primaryAction={{
            label: isEditing ? t('common.save') : t('common.create'),
            onPress: onSave,
            disabled: !canSave,
            loading: saving,
          }}
          subtitle={source === 'share' ? t('editor.from_share') : undefined}
          title={isEditing ? t('editor.edit_title') : t('editor.new_title')}
        />
      )}
    </>
  )
}
