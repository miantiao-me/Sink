import { Copy, CopyCheck, Ellipsis, Eraser, Link2, QrCode, SquarePen, UserCog } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useMediaQuery } from '@/hooks/use-media-query'
import type { DashboardLink } from '@/types/dashboard-links'

import { DeleteLinkDialog } from './DeleteLinkDialog'
import { LinkEditorModal } from './editor/LinkEditorModal'
import { LinkQRCode } from './QRCode'
import { QRCodeDialog } from './QRCodeDialog'
import { ReassignOwnerModal } from './ReassignOwnerModal'

type LinkDialogType = 'qr' | 'edit' | 'delete' | 'owner' | null

export interface LinkActionsProps {
  link: DashboardLink
  shortLink: string
  icon: string
  showOwnerControls: boolean
}

export function LinkActions({ link, shortLink, icon, showOwnerControls }: LinkActionsProps) {
  const { t } = useTranslation()
  const isDesktop = useMediaQuery('(min-width: 640px)', true)
  const [copied, setCopied] = useState(false)
  const [activeDialog, setActiveDialog] = useState<LinkDialogType>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
    }
  }, [])

  const handleCopy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shortLink)
      } else {
        const textarea = document.createElement('textarea')
        textarea.value = shortLink
        textarea.setAttribute('readonly', '')
        textarea.style.position = 'fixed'
        textarea.style.opacity = '0'
        document.body.appendChild(textarea)
        textarea.select()
        const ok = document.execCommand('copy')
        document.body.removeChild(textarea)
        if (!ok) throw new Error('Copy failed')
      }
      setCopied(true)
      toast.success(t('links.copy_success'))
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
      copyTimerRef.current = setTimeout(() => setCopied(false), 1400)
    } catch {
      toast.error(t('links.copy_failed'))
    }
  }

  const openDialog = (dialog: Exclude<LinkDialogType, null>) => {
    setMenuOpen(false)
    setActiveDialog(dialog)
  }

  const buttonSize = isDesktop ? 'icon' : 'icon-lg'

  return (
    <>
      <div className="relative z-20 flex shrink-0 items-center justify-end gap-1 sm:gap-0">
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size={buttonSize}
                aria-label={copied ? t('links.copy_success') : shortLink}
                onClick={() => {
                  void handleCopy()
                }}
              >
                {copied ? (
                  <CopyCheck aria-hidden="true" className="size-4 text-emerald-500" />
                ) : (
                  <Copy aria-hidden="true" className="size-4" />
                )}
              </Button>
            }
          />
          <TooltipContent>{t('links.copy_short_link')}</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size={buttonSize}
                nativeButton={false}
                render={
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={link.url}
                  />
                }
              >
                <Link2 aria-hidden="true" />
              </Button>
            }
          />
          <TooltipContent>{t('links.open_target_url')}</TooltipContent>
        </Tooltip>

        {isDesktop ? (
          <Popover>
            <Tooltip>
              <TooltipTrigger
                render={
                  <PopoverTrigger
                    render={
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={t('links.download_qr_code')}
                      >
                        <QrCode aria-hidden="true" />
                      </Button>
                    }
                  />
                }
              />
              <TooltipContent>{t('links.download_qr_code')}</TooltipContent>
            </Tooltip>
            <PopoverContent className="w-auto">
              <LinkQRCode data={shortLink} image={icon} />
            </PopoverContent>
          </Popover>
        ) : null}

        <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
          <Tooltip>
            <TooltipTrigger
              render={
                <DropdownMenuTrigger
                  render={
                    <Button
                      type="button"
                      data-link-actions-trigger=""
                      variant="ghost"
                      size={buttonSize}
                      aria-label={t('links.more_actions')}
                    >
                      <Ellipsis aria-hidden="true" />
                    </Button>
                  }
                />
              }
            />
            <TooltipContent>{t('links.more_actions')}</TooltipContent>
          </Tooltip>
          <DropdownMenuContent align="end">
            {!isDesktop ? (
              <DropdownMenuItem onClick={() => openDialog('qr')}>
                <QrCode aria-hidden="true" />
                {t('links.download_qr_code')}
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem onClick={() => openDialog('edit')}>
              <SquarePen aria-hidden="true" />
              {t('common.edit')}
            </DropdownMenuItem>
            {showOwnerControls ? (
              <DropdownMenuItem onClick={() => openDialog('owner')}>
                <UserCog aria-hidden="true" />
                {t('links.owner.reassign')}
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={() => openDialog('delete')}>
              <Eraser aria-hidden="true" />
              {t('common.delete')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <QRCodeDialog
        open={activeDialog === 'qr'}
        onOpenChange={(open) => !open && setActiveDialog(null)}
        data={shortLink}
        image={icon}
      />
      <LinkEditorModal
        open={activeDialog === 'edit'}
        onOpenChange={(open) => !open && setActiveDialog(null)}
        link={link}
      />
      <DeleteLinkDialog
        open={activeDialog === 'delete'}
        onOpenChange={(open) => !open && setActiveDialog(null)}
        link={link}
      />
      {showOwnerControls ? (
        <ReassignOwnerModal
          open={activeDialog === 'owner'}
          onOpenChange={(open) => !open && setActiveDialog(null)}
          link={link}
        />
      ) : null}
    </>
  )
}
