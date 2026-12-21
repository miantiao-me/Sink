import { AlertTriangle, Check, Copy } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { ResponsiveModal } from '@/components/ResponsiveModal'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { getAuthToken } from '@/lib/auth-token'

export interface PairClientDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function PairClientDialog({ open, onOpenChange }: PairClientDialogProps) {
  const { t } = useTranslation()
  const [ready, setReady] = useState(false)
  const [copied, setCopied] = useState(false)
  const containerRef = useRef<HTMLDivElement | null>(null)

  const connectUri = useMemo(() => {
    if (!open || typeof window === 'undefined') return ''
    const token = getAuthToken()
    if (!token) return ''
    const params = new URLSearchParams({
      url: window.location.origin,
      token,
    })
    return `sink://connect?${params.toString()}`
  }, [open])

  useEffect(() => {
    if (!open || !connectUri) return
    const container = containerRef.current
    if (!container) return

    let cancelled = false
    void import('qr-code-styling').then(({ default: QRCodeStyling }) => {
      if (cancelled) return
      container.innerHTML = ''
      const qrCode = new QRCodeStyling({
        width: 240,
        height: 240,
        data: connectUri,
        type: 'svg',
        margin: 10,
        qrOptions: { typeNumber: 0, mode: 'Byte', errorCorrectionLevel: 'M' },
        dotsOptions: { type: 'dots', color: '#09090b' },
        backgroundOptions: { color: '#ffffff' },
        cornersSquareOptions: { type: 'extra-rounded', color: '#09090b' },
        cornersDotOptions: { type: 'dot', color: '#09090b' },
      })
      qrCode.append(container)
      setReady(true)
    })

    return () => {
      cancelled = true
      container.innerHTML = ''
      setReady(false)
    }
  }, [open, connectUri])

  const handleCopyUri = async () => {
    if (!connectUri) return
    try {
      await navigator.clipboard.writeText(connectUri)
      setCopied(true)
      toast.success(t('sidebar.pair.copied'))
      window.setTimeout(() => setCopied(false), 1400)
    } catch {
      toast.error(t('links.copy_failed'))
    }
  }

  return (
    <ResponsiveModal
      open={open}
      onOpenChange={onOpenChange}
      title={t('sidebar.pair.title')}
      description={t('sidebar.pair.description')}
      footer={
        <Button
          type="button"
          variant="secondary"
          className="w-full sm:w-auto"
          onClick={() => onOpenChange(false)}
        >
          {t('common.close')}
        </Button>
      }
    >
      <div className="flex flex-col items-center gap-4">
        <Alert variant="destructive">
          <AlertTriangle aria-hidden="true" className="size-4" />
          <AlertTitle>{t('sidebar.pair.warning_title')}</AlertTitle>
          <AlertDescription>{t('sidebar.pair.warning_description')}</AlertDescription>
        </Alert>

        <div className="relative flex size-[250px] items-center justify-center rounded-xl border border-border bg-white p-1 shadow-xs">
          {!ready ? <Skeleton className="absolute inset-2 rounded-lg" /> : null}
          <div
            ref={containerRef}
            aria-label={t('sidebar.pair.qr_label')}
            className="size-[240px]"
          />
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!connectUri}
          onClick={() => {
            void handleCopyUri()
          }}
        >
          {copied ? (
            <Check aria-hidden="true" className="size-4 text-emerald-500" />
          ) : (
            <Copy aria-hidden="true" className="size-4" />
          )}
          {copied ? t('sidebar.pair.copied') : t('sidebar.pair.copy_uri')}
        </Button>
      </div>
    </ResponsiveModal>
  )
}
