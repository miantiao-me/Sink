import { Download, QrCode } from 'lucide-react'
import type QRCodeStyling from 'qr-code-styling'
import { useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { Translator } from '~/lib/i18n'

interface QrCodePopoverProps {
  url: string
  slug: string
  t: Translator
  size?: 'icon-sm' | 'icon-xs' | 'sm'
}

export function QrCodePopover({ url, slug, t, size = 'icon-sm' }: QrCodePopoverProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const qrRef = useRef<QRCodeStyling | null>(null)
  const qrCtorRef = useRef<typeof QRCodeStyling | null>(null)

  useEffect(() => {
    if (!open) return
    let cancelled = false

    const frame = requestAnimationFrame(() => {
      void (async () => {
        const { default: QRCodeStylingCtor } = await import('qr-code-styling')
        if (cancelled) return
        const container = containerRef.current
        if (!container) return

        qrCtorRef.current = QRCodeStylingCtor
        container.innerHTML = ''
        const qr = new QRCodeStylingCtor({
          width: 184,
          height: 184,
          data: url,
          type: 'svg',
          margin: 8,
          qrOptions: { typeNumber: 0, mode: 'Byte', errorCorrectionLevel: 'Q' },
          dotsOptions: { type: 'dots', color: '#000000' },
          backgroundOptions: { color: '#ffffff' },
          cornersSquareOptions: { type: 'extra-rounded', color: '#000000' },
          cornersDotOptions: { type: 'dot', color: '#000000' },
        })
        qrRef.current = qr
        qr.append(container)
      })()
    })

    return () => {
      cancelled = true
      cancelAnimationFrame(frame)
      qrRef.current = null
    }
  }, [open, url])

  const handleDownload = () => {
    const qr = qrRef.current
    const QRCodeStylingCtor = qrCtorRef.current
    if (!qr || !QRCodeStylingCtor) return
    // Instantiate fresh for download because qr-code-styling 1.9.2 reuses canvas across exports.
    void new QRCodeStylingCtor(qr._options).download({
      extension: 'png',
      name: `qr_${slug || 'sink'}`,
    })
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size={size}
            aria-label={t('popup.qr.show')}
            title={t('popup.qr.show')}
          />
        }
      >
        <QrCode className="size-3.5" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-auto gap-3 p-3">
        <div
          ref={containerRef}
          aria-label={t('popup.qr.alt', { url })}
          className="flex size-[192px] items-center justify-center rounded-md border border-border bg-white p-1"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full"
          onClick={handleDownload}
        >
          <Download className="size-3.5" aria-hidden="true" />
          {t('popup.qr.download')}
        </Button>
      </PopoverContent>
    </Popover>
  )
}
