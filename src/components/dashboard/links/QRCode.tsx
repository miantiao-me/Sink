import { Download } from 'lucide-react'
import QRCodeStyling from 'qr-code-styling'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

export interface LinkQRCodeProps {
  data: string
  image?: string
}

export function LinkQRCode({ data, image = '' }: LinkQRCodeProps) {
  const { t } = useTranslation()
  const [color, setColor] = useState('#000000')
  const containerRef = useRef<HTMLDivElement | null>(null)
  const qrRef = useRef<QRCodeStyling | null>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    container.innerHTML = ''
    const qrCode = new QRCodeStyling({
      width: 256,
      height: 256,
      data,
      type: 'svg',
      margin: 10,
      qrOptions: { typeNumber: 0, mode: 'Byte', errorCorrectionLevel: 'Q' },
      imageOptions: { hideBackgroundDots: true, imageSize: 0.4, margin: 2 },
      dotsOptions: { type: 'dots', color: '#000000' },
      backgroundOptions: { color: '#ffffff' },
      image: '',
      cornersSquareOptions: { type: 'extra-rounded', color: '#000000' },
      cornersDotOptions: { type: 'dot', color: '#000000' },
    })
    qrRef.current = qrCode
    qrCode.append(container)

    if (!image) return

    let cancelled = false
    const signal = AbortSignal.timeout(3000)

    void (async () => {
      try {
        const response = await fetch(image, { mode: 'cors', credentials: 'omit', signal })
        if (!response.ok || cancelled) return
        const iconUrl = URL.createObjectURL(await response.blob())
        try {
          const icon = new Image()
          icon.src = iconUrl
          await icon.decode()
          if (cancelled || signal.aborted) return
          const canvas = document.createElement('canvas')
          canvas.width = 128
          canvas.height = 128
          const context = canvas.getContext('2d')
          if (!context) return
          const scale = Math.min(128 / icon.naturalWidth, 128 / icon.naturalHeight)
          const width = icon.naturalWidth * scale
          const height = icon.naturalHeight * scale
          context.drawImage(icon, (128 - width) / 2, (128 - height) / 2, width, height)
          qrCode.update({ image: canvas.toDataURL() })
        } finally {
          URL.revokeObjectURL(iconUrl)
        }
      } catch {
        // Plain QR code is already rendered and downloadable.
      }
    })()

    return () => {
      cancelled = true
      container.innerHTML = ''
      qrRef.current = null
    }
  }, [data, image])

  useEffect(() => {
    qrRef.current?.update({
      dotsOptions: { type: 'dots', color },
      cornersSquareOptions: { type: 'extra-rounded', color },
      cornersDotOptions: { type: 'dot', color },
    })
  }, [color])

  const handleDownload = () => {
    const qrCode = qrRef.current
    if (!qrCode) return
    const slug = data.split('/').pop() || 'link'
    // qr-code-styling 1.9.2 reuses the PNG canvas from the first export, so instantiate fresh for download.
    void new QRCodeStyling(qrCode._options).download({
      extension: 'png',
      name: `qr_${slug}`,
    })
  }

  return (
    <div className="flex flex-col items-center gap-4">
      <div
        ref={containerRef}
        data-text={data}
        aria-label={t('links.qr.text_alternative', { url: data })}
        className="rounded-lg border border-border bg-white p-1 shadow-sm"
      />
      <div className="flex items-center gap-4">
        <div className="relative flex items-center">
          <label
            className="relative size-11 cursor-pointer overflow-hidden rounded-full border border-input ring-offset-background focus-within:ring-3 focus-within:ring-ring/50 lg:size-9"
            style={{ backgroundColor: color }}
            title={t('links.change_qr_color')}
          >
            <input
              type="color"
              value={color}
              onChange={(event) => setColor(event.target.value)}
              className="absolute inset-0 size-full cursor-pointer opacity-0"
              aria-label={t('links.change_qr_color')}
              title={t('links.change_qr_color')}
            />
          </label>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11 lg:min-h-8"
          onClick={handleDownload}
        >
          <Download aria-hidden="true" className="mr-2 size-4" />
          {t('links.download_qr_code')}
        </Button>
      </div>
    </div>
  )
}
