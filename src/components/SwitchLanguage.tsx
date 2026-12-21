import { Check, Languages } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { setAppLocale, SUPPORTED_LOCALES } from '@/lib/i18n'

export function SwitchLanguage() {
  const { t, i18n } = useTranslation()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="icon" aria-label={t('layouts.header.select_language')}>
            <Languages aria-hidden="true" />
            <span className="sr-only">{t('layouts.header.select_language')}</span>
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="min-w-44">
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
              <Check aria-hidden="true" className="ml-auto size-4" />
            ) : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
