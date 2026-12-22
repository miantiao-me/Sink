import { ArrowUpDown } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useLinksStore } from '@/stores/useLinksStore'

export function LinksSort() {
  const { t } = useTranslation()
  const sort = useLinksStore((state) => state.sort)
  const setSort = useLinksStore((state) => state.setSort)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="outline" aria-label={t(`links.sort.${sort}`)}>
            <ArrowUpDown aria-hidden="true" className="size-4 sm:mr-2" />
            <span className="hidden sm:inline">{t(`links.sort.${sort}`)}</span>
          </Button>
        }
      />
      <DropdownMenuContent>
        <DropdownMenuItem onClick={() => setSort('newest')}>
          {t('links.sort.newest')}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setSort('oldest')}>
          {t('links.sort.oldest')}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setSort('az')}>{t('links.sort.az')}</DropdownMenuItem>
        <DropdownMenuItem onClick={() => setSort('za')}>{t('links.sort.za')}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
