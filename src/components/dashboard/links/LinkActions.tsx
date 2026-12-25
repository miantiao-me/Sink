import {
  Copy,
  CopyCheck,
  CopyPlus,
  Ellipsis,
  Eraser,
  Link2,
  QrCode,
  SquarePen,
  UserCog,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { toast } from '#shared/utils/browser-toast'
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
import { useCopyFeedback } from '@/lib/clipboard'
import type { DashboardLink } from '@/types/dashboard-links'

import { DeleteLinkDialog } from './DeleteLinkDialog'
import { LinkEditorModal } from './editor/LinkEditorModal'
import { LinkQRCode } from './QRCode'
import { QRCodeDialog } from './QRCodeDialog'
import { ReassignOwnerModal } from './ReassignOwnerModal'

type LinkDialogType = 'qr' | 'edit' | 'duplicate' | 'delete' | 'owner' | null

export interface LinkActionsProps {
  link: DashboardLink
  shortLink: string
  icon: string
  showOwnerControls: boolean
}

export function LinkActions({ link, shortLink, icon, showOwnerControls }: LinkActionsProps) {
  const { t } = useTranslation()
  const isDesktop = useMediaQuery('(min-width: 640px)', true)
  const { copied, copy } = useCopyFeedback(1400)
  const [activeDialog, setActiveDialog] = useState<LinkDialogType>(null)
  const [menuOpen, setMenuOpen] = useState(false)

  const handleCopy = async () => {
    const ok = await copy(shortLink)
    if (ok) toast.success(t('links.copy_success'))
    else toast.error(t('links.copy_failed'))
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
                  <CopyCheck aria-hidden="true" className="size-4 text-success" />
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
                    rel="nofollow noopener noreferrer"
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
            <DropdownMenuItem onClick={() => openDialog('duplicate')}>
              <CopyPlus aria-hidden="true" />
              {t('links.duplicate')}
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
      <LinkEditorModal
        open={activeDialog === 'duplicate'}
        onOpenChange={(open) => !open && setActiveDialog(null)}
        duplicateOf={link}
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
