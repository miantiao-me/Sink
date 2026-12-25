import {
  ArrowUpCircle,
  Check,
  Coffee,
  Languages,
  Laptop,
  Moon,
  Palette,
  Sparkles,
  Sun,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { APP_CONFIG } from '#shared/config/app'
import { CHART_PALETTES } from '#shared/config/chart-palettes'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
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
import { CHART_EFFECTS, useThemeStore } from '@/stores/useThemeStore'

export function NavSecondary({ className }: { className?: string }) {
  const { t, i18n } = useTranslation()
  const { isMobile, state } = useSidebar()
  const preference = useThemeStore((s) => s.preference)
  const resolved = useThemeStore((s) => s.resolved)
  const chartEffect = useThemeStore((s) => s.chartEffect)
  const setChartEffect = useThemeStore((s) => s.setChartEffect)
  const chartPalette = useThemeStore((s) => s.chartPalette)
  const setTheme = useThemeStore((s) => s.setTheme)
  const setChartPalette = useThemeStore((s) => s.setChartPalette)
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
        <SidebarMenu className={cn(isExpanded ? 'flex-row items-center' : 'items-start')}>
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip={t('sidebar.coffee')}
              className="w-9 justify-center px-0"
              render={
                <a
                  href={APP_CONFIG.coffee}
                  target="_blank"
                  rel="nofollow noopener noreferrer"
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
                    href={`${APP_CONFIG.github}/releases`}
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
                    <span aria-hidden="true">{locale.emoji}</span>
                    <span className="flex-1">{locale.name}</span>
                    {i18n.language === locale.code ? (
                      <Check aria-hidden="true" className="size-3.5 text-muted-foreground" />
                    ) : null}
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
              <DropdownMenuContent align={menuAlign} side={menuSide} className="min-w-56">
                <DropdownMenuItem onClick={() => setTheme('light')}>
                  <Sun aria-hidden="true" />
                  <span className="flex-1">{t('theme.light')}</span>
                  {preference === 'light' ? (
                    <Check aria-hidden="true" className="size-3.5 text-muted-foreground" />
                  ) : null}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setTheme('dark')}>
                  <Moon aria-hidden="true" />
                  <span className="flex-1">{t('theme.dark')}</span>
                  {preference === 'dark' ? (
                    <Check aria-hidden="true" className="size-3.5 text-muted-foreground" />
                  ) : null}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setTheme('system')}>
                  <Laptop aria-hidden="true" />
                  <span className="flex-1">{t('theme.system')}</span>
                  {preference === 'system' ? (
                    <Check aria-hidden="true" className="size-3.5 text-muted-foreground" />
                  ) : null}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <div className="flex items-center gap-1.5 px-2 py-1 text-xs font-medium text-muted-foreground">
                  <Palette aria-hidden="true" className="size-3" />
                  <span>{t('theme.chart_palette')}</span>
                </div>
                {CHART_PALETTES.map((palette) => {
                  const swatches = resolved === 'dark' ? palette.dark : palette.light
                  const active = chartPalette === palette.id
                  return (
                    <DropdownMenuItem key={palette.id} onClick={() => setChartPalette(palette.id)}>
                      <span className="inline-flex items-center gap-1" aria-hidden="true">
                        {(['chart1', 'chart2', 'chart3', 'chart4', 'chart5'] as const).map(
                          (key) => (
                            <span
                              key={key}
                              className="size-2.5 rounded-full border border-border"
                              style={{ backgroundColor: swatches[key] }}
                            />
                          ),
                        )}
                      </span>
                      <span className="flex-1">{palette.name}</span>
                      {active ? (
                        <Check aria-hidden="true" className="size-3.5 text-muted-foreground" />
                      ) : null}
                    </DropdownMenuItem>
                  )
                })}
                <DropdownMenuSeparator />
                <div className="flex items-center gap-1.5 px-2 py-1 text-xs font-medium text-muted-foreground">
                  <Sparkles aria-hidden="true" className="size-3" />
                  <span>{t('theme.chart_effect')}</span>
                </div>
                {CHART_EFFECTS.map((effect) => (
                  <DropdownMenuItem key={effect} onClick={() => setChartEffect(effect)}>
                    <span className="flex-1 capitalize">
                      {effect === 'off' ? t('theme.effect_off') : effect}
                    </span>
                    {chartEffect === effect ? <Check aria-hidden="true" /> : null}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}
