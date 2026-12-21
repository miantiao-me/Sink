import { ArrowUpDown, Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useLinksStore } from '@/stores/useLinksStore'

const SORT_OPTIONS = ['newest', 'oldest', 'az', 'za'] as const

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
        {SORT_OPTIONS.map((option) => (
          <DropdownMenuItem key={option} onClick={() => setSort(option)}>
            <span>{t(`links.sort.${option}`)}</span>
            {sort === option ? <Check aria-hidden="true" className="ml-auto size-4" /> : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
