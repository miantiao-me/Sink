import { useTranslation } from 'react-i18next'

import { ResponsiveModal } from '@/components/ResponsiveModal'

import { LinkQRCode } from './QRCode'

export interface QRCodeDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  data: string
  image?: string
}

export function QRCodeDialog({ open, onOpenChange, data, image }: QRCodeDialogProps) {
  const { t } = useTranslation()

  return (
    <ResponsiveModal open={open} onOpenChange={onOpenChange} title={t('links.download_qr_code')}>
      {open ? <LinkQRCode data={data} image={image} /> : null}
    </ResponsiveModal>
  )
}
