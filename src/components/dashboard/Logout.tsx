import { useNavigate } from '@tanstack/react-router'
import { LogOut } from 'lucide-react'
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { getAuthToken, removeAuthToken } from '@/lib/auth-token'
import { useAuthStore } from '@/stores/useAuthStore'

export interface LogoutDialogProps {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  showTrigger?: boolean
  trigger?: ReactElement
}

export function LogoutDialog({
  open,
  onOpenChange,
  showTrigger = true,
  trigger,
}: LogoutDialogProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const authMethod = useAuthStore((state) => state.authMethod)
  const accessEnabled = useAuthStore((state) => state.accessEnabled)
  const clearAuthSession = useAuthStore((state) => state.clearAuthSession)

  const handleLogout = () => {
    const method = authMethod || (getAuthToken() ? 'site-token' : 'access-user')
    const shouldLogoutAccess =
      accessEnabled || method === 'access-user' || method === 'access-service'
    removeAuthToken()
    clearAuthSession()

    if (shouldLogoutAccess) {
      window.location.assign('/cdn-cgi/access/logout')
      return
    }

    void navigate({ to: '/dashboard/login' })
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      {trigger || showTrigger ? (
        <AlertDialogTrigger
          render={
            trigger ?? (
              <Button type="button" variant="ghost" size="icon-lg" aria-label={t('logout.action')}>
                <LogOut aria-hidden="true" />
              </Button>
            )
          }
        />
      ) : null}
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('logout.title')}</AlertDialogTitle>
          <AlertDialogDescription>{t('logout.confirm')}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={handleLogout}>
            {t('logout.action')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
