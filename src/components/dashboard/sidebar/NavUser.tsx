import { ChevronsUpDown, LogOut, QrCode } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { LogoutDialog } from '@/components/dashboard/Logout'
import { PairClientDialog } from '@/components/dashboard/PairClientDialog'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar'
import { getAuthToken } from '@/lib/auth-token'
import { useAuthStore } from '@/stores/useAuthStore'

export function NavUser() {
  const { t } = useTranslation()
  const { isMobile } = useSidebar()
  const authMethod = useAuthStore((state) => state.authMethod)
  const userEmail = useAuthStore((state) => state.userEmail)
  const [menuOpen, setMenuOpen] = useState(false)
  const [pairOpen, setPairOpen] = useState(false)
  const [logoutOpen, setLogoutOpen] = useState(false)
  const [avatar, setAvatar] = useState<{ email: string; url: string }>({ email: '', url: '' })
  const canPairClient = authMethod === 'site-token' && Boolean(getAuthToken())

  const name = userEmail?.split('@')[0] || ''
  const email = userEmail || ''
  const avatarFallback = name.charAt(0).toUpperCase() || 'R'
  const avatarUrl = userEmail && avatar.email === userEmail ? avatar.url : ''

  useEffect(() => {
    if (!userEmail || typeof crypto === 'undefined' || !crypto.subtle) return

    let cancelled = false
    const bytes = new TextEncoder().encode(userEmail.trim().toLowerCase())
    void crypto.subtle.digest('SHA-256', bytes).then((digest) => {
      if (cancelled) return
      const hash = Array.from(new Uint8Array(digest), (byte) =>
        byte.toString(16).padStart(2, '0'),
      ).join('')
      setAvatar({ email: userEmail, url: `https://gravatar.webp.se/avatar/${hash}?d=404` })
    })

    return () => {
      cancelled = true
    }
  }, [userEmail])

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton
                size="lg"
                aria-label={name || t('logout.action')}
                className="data-open:bg-sidebar-accent data-open:text-sidebar-accent-foreground"
              >
                <Avatar className="size-8 rounded-full">
                  {avatarUrl ? <AvatarImage src={avatarUrl} alt="" /> : null}
                  <AvatarFallback className="rounded-full">{avatarFallback}</AvatarFallback>
                </Avatar>
                <div className="grid min-w-0 flex-1 text-left text-sm/tight">
                  <span className="truncate font-medium capitalize">{name}</span>
                  <span className="truncate text-xs text-muted-foreground">{email}</span>
                </div>
                <ChevronsUpDown aria-hidden="true" className="ml-auto size-4" />
              </SidebarMenuButton>
            }
          />
          <DropdownMenuContent
            className="w-(--anchor-width) min-w-56"
            side={isMobile ? 'bottom' : 'right'}
            align="end"
            sideOffset={4}
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel className="p-0">
                <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                  <Avatar className="size-8 rounded-full">
                    {avatarUrl ? <AvatarImage src={avatarUrl} alt="" /> : null}
                    <AvatarFallback className="rounded-full">{avatarFallback}</AvatarFallback>
                  </Avatar>
                  <div className="grid min-w-0 flex-1 text-left text-sm/tight">
                    <span className="truncate font-semibold capitalize">{name}</span>
                    <span className="truncate text-xs text-muted-foreground">{email}</span>
                  </div>
                </div>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            {canPairClient ? (
              <>
                <DropdownMenuItem
                  onClick={() => {
                    setMenuOpen(false)
                    setPairOpen(true)
                  }}
                >
                  <QrCode aria-hidden="true" />
                  {t('sidebar.pair.action')}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
              </>
            ) : null}
            <DropdownMenuItem
              variant="destructive"
              onClick={() => {
                setMenuOpen(false)
                setLogoutOpen(true)
              }}
            >
              <LogOut aria-hidden="true" />
              {t('logout.action')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {canPairClient ? <PairClientDialog open={pairOpen} onOpenChange={setPairOpen} /> : null}
        <LogoutDialog open={logoutOpen} onOpenChange={setLogoutOpen} showTrigger={false} />
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
