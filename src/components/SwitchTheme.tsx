import { Check, Laptop, Moon, Sun } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useThemeStore } from '@/stores/useThemeStore'

export function SwitchTheme() {
  const { t } = useTranslation()
  const preference = useThemeStore((state) => state.preference)
  const setTheme = useThemeStore((state) => state.setTheme)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="icon" aria-label={t('theme.toggle')}>
            <Sun
              aria-hidden="true"
              className="absolute scale-100 transition-[transform,opacity] dark:scale-0"
            />
            <Moon
              aria-hidden="true"
              className="scale-0 transition-[transform,opacity] dark:scale-100"
            />
            <span className="sr-only">{t('theme.toggle')}</span>
          </Button>
        }
      />
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => setTheme('light')}>
          <Sun aria-hidden="true" />
          <span>{t('theme.light')}</span>
          {preference === 'light' ? <Check aria-hidden="true" className="ml-auto size-4" /> : null}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setTheme('dark')}>
          <Moon aria-hidden="true" />
          <span>{t('theme.dark')}</span>
          {preference === 'dark' ? <Check aria-hidden="true" className="ml-auto size-4" /> : null}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setTheme('system')}>
          <Laptop aria-hidden="true" />
          <span>{t('theme.system')}</span>
          {preference === 'system' ? <Check aria-hidden="true" className="ml-auto size-4" /> : null}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
