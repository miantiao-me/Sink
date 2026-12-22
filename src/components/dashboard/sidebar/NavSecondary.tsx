import { ArrowUpCircle, Coffee, Languages, Laptop, Moon, Sun } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { APP_CONFIG } from '#shared/config/app'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar'
import { useVersionCheck } from '@/hooks/use-version-check'
import { setAppLocale, SUPPORTED_LOCALES } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { useThemeStore } from '@/stores/useThemeStore'

export function NavSecondary({ className }: { className?: string }) {
  const { t } = useTranslation()
  const { isMobile, state } = useSidebar()
  const setTheme = useThemeStore((state) => state.setTheme)
  const { hasUpdate, currentVersion, latestVersion } = useVersionCheck()

  const isExpanded = isMobile || state === 'expanded'
  const menuAlign = isMobile ? 'end' : state === 'collapsed' ? 'start' : 'end'
  const menuSide = isMobile ? 'top' : state === 'collapsed' ? 'inline-end' : 'top'
  const releaseLabel = t('sidebar.update', {
    current: currentVersion,
    version: latestVersion ?? '',
  })

  return (
    <SidebarGroup className={className}>
      <SidebarGroupContent>
        <SidebarMenu className={cn(isExpanded ? 'flex-row items-center' : 'items-center')}>
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip={t('sidebar.coffee')}
              className="w-9 justify-center px-0"
              render={
                <a
                  href={APP_CONFIG.coffee}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t('sidebar.coffee')}
                />
              }
            >
              <Coffee aria-hidden="true" />
            </SidebarMenuButton>
          </SidebarMenuItem>

          {hasUpdate ? (
            <SidebarMenuItem>
              <SidebarMenuButton
                tooltip={releaseLabel}
                className="relative w-9 justify-center px-0"
                render={
                  <a
                    href="https://github.com/ccbikai/Sink/releases"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={releaseLabel}
                  />
                }
              >
                <ArrowUpCircle aria-hidden="true" />
                <span
                  aria-hidden="true"
                  className="absolute end-0.5 top-0.5 size-1.5 rounded-full bg-success motion-safe:animate-pulse"
                />
              </SidebarMenuButton>
            </SidebarMenuItem>
          ) : null}

          <SidebarMenuItem className={cn(isExpanded && 'ms-auto')}>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <SidebarMenuButton
                    tooltip={t('layouts.header.select_language')}
                    aria-label={t('layouts.header.select_language')}
                    className="w-9 justify-center px-0"
                  >
                    <Languages aria-hidden="true" />
                  </SidebarMenuButton>
                }
              />
              <DropdownMenuContent align={menuAlign} side={menuSide} className="min-w-44">
                {SUPPORTED_LOCALES.map((locale) => (
                  <DropdownMenuItem
                    key={locale.code}
                    className="whitespace-nowrap"
                    onClick={() => {
                      void setAppLocale(locale.code)
                    }}
                  >
                    <span>{locale.emoji}</span>
                    <span>{locale.name}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>

          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <SidebarMenuButton
                    tooltip={t('theme.toggle')}
                    aria-label={t('theme.toggle')}
                    className="w-9 justify-center px-0"
                  >
                    <Sun aria-hidden="true" className="dark:hidden" />
                    <Moon aria-hidden="true" className="hidden dark:block" />
                  </SidebarMenuButton>
                }
              />
              <DropdownMenuContent align={menuAlign} side={menuSide}>
                <DropdownMenuItem onClick={() => setTheme('light')}>
                  <Sun aria-hidden="true" />
                  {t('theme.light')}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setTheme('dark')}>
                  <Moon aria-hidden="true" />
                  {t('theme.dark')}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setTheme('system')}>
                  <Laptop aria-hidden="true" />
                  {t('theme.system')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}
