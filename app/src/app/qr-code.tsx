import { router, Stack, useLocalSearchParams } from 'expo-router'
import { useCallback } from 'react'
import { Platform } from 'react-native'

import { QrCodeView } from '@/components/links/qr-code-view'
import { ModalSheetContainer, ModalSheetHeader } from '@/components/ui'
import { useI18n } from '@/lib/i18n/provider'

export default function QRCodeScreen() {
  return (
    <ModalSheetContainer>
      <QRCodeContent />
    </ModalSheetContainer>
  )
}

function QRCodeContent() {
  const { shortURL = '', slug = 'link' } = useLocalSearchParams<{
    shortURL?: string
    slug?: string
  }>()
  const { t } = useI18n()

  const handleClose = useCallback(() => {
    router.back()
  }, [])

  return (
    <>
      {Platform.OS === 'ios' ? (
        <>
          <Stack.Title>{t('qr.title')}</Stack.Title>
          <Stack.Toolbar placement="left">
            <Stack.Toolbar.Button
              accessibilityLabel={t('common.close')}
              icon="xmark"
              onPress={handleClose}
            >
              {t('common.close')}
            </Stack.Toolbar.Button>
          </Stack.Toolbar>
        </>
      ) : (
        <ModalSheetHeader onClose={handleClose} title={t('qr.title')} />
      )}

      <QrCodeView shortURL={shortURL} slug={slug} />
    </>
  )
}
