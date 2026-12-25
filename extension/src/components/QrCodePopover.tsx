import { Download, QrCode } from 'lucide-react'
import type { Options as QRCodeOptions } from 'qr-code-styling'
import { useEffect, useRef } from 'react'

import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { Translator } from '~/lib/i18n'

interface QrCodeProps {
  url: string
  slug: string
  t: Translator
}

function buildQrOptions(url: string): QRCodeOptions {
  return {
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
  }
}

export function QrCodePreview({ url, slug, t }: QrCodeProps) {
  const containerRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    let cancelled = false
    void import('qr-code-styling').then(({ default: QRCodeStyling }) => {
      if (!cancelled) new QRCodeStyling(buildQrOptions(url)).append(container)
    })
    return () => {
      cancelled = true
      container.replaceChildren()
    }
  }, [url])

  async function handleDownload() {
    const { default: QRCodeStyling } = await import('qr-code-styling')
    // Use a fresh canvas for each export.
    await new QRCodeStyling(buildQrOptions(url)).download({
      extension: 'png',
      name: `qr_${slug || 'sink'}`,
    })
  }

  return (
    <div className="mx-auto flex w-48 flex-col gap-2">
      <figure
        ref={containerRef}
        aria-label={t('popup.qr.alt', { url })}
        className="grid aspect-square place-items-center rounded-md bg-white"
      />
      <Button type="button" variant="outline" size="sm" onClick={handleDownload}>
        <Download aria-hidden="true" />
        {t('popup.qr.download')}
      </Button>
    </div>
  )
}

export function QrCodePopover(props: QrCodeProps) {
  const label = props.t('popup.qr.show')
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button type="button" variant="ghost" size="icon-xs" aria-label={label} title={label} />
        }
      >
        <QrCode className="size-3.5" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="end" className="max-h-[calc(100dvh-1rem)] w-auto overflow-y-auto">
        <QrCodePreview {...props} />
      </PopoverContent>
    </Popover>
  )
}
