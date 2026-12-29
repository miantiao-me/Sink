import { CircleCheck, CircleX, ExternalLink, WifiOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { getDashboardLinkDetailUrl, getLinkCheckResultLabelKey } from '@/lib/link-check'
import type { LinkCheckResult } from '@/types'

export interface CheckResultsTableProps {
  results: LinkCheckResult[]
  emptyMessage: string
  selectedSlugs?: Set<string>
  selectionDisabled?: boolean
  onToggleSlug?: (slug: string) => void
  onToggleAll?: (slugs: string[], checked: boolean) => void
}

function getResultVariant(result: LinkCheckResult): 'secondary' | 'destructive' {
  return result.skipped || result.ok ? 'secondary' : 'destructive'
}

export function CheckResultsTable({
  results,
  emptyMessage,
  selectedSlugs,
  selectionDisabled = false,
  onToggleSlug,
  onToggleAll,
}: CheckResultsTableProps) {
  const { t } = useTranslation()
  if (!results.length)
    return <output className="py-6 text-center text-muted-foreground">{emptyMessage}</output>

  const selectable = Boolean(selectedSlugs && onToggleSlug && onToggleAll)
  const visibleSlugs = results.map((item) => item.slug)
  const allVisibleSelected =
    selectable && visibleSlugs.length > 0 && visibleSlugs.every((slug) => selectedSlugs!.has(slug))
  const someVisibleSelected =
    selectable && visibleSlugs.some((slug) => selectedSlugs!.has(slug)) && !allVisibleSelected

  return (
    <Table className="table-fixed">
      <TableHeader>
        <TableRow>
          {selectable ? (
            <TableHead className="w-10">
              <Checkbox
                checked={allVisibleSelected}
                indeterminate={someVisibleSelected}
                disabled={selectionDisabled}
                aria-label={t('check.batch.select_all')}
                onCheckedChange={(checked) => onToggleAll?.(visibleSlugs, checked === true)}
              />
            </TableHead>
          ) : null}
          <TableHead>{t('check.table.slug')}</TableHead>
          <TableHead className="w-2/5 @2xl:w-48">{t('check.table.result')}</TableHead>
          <TableHead className="hidden w-28 text-end @2xl:table-cell">
            {t('check.table.duration')}
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {results.map((result, index) => {
          const variant = getResultVariant(result)
          const duration = t('check.duration_ms', { duration: result.duration })
          const Icon = result.status === 0 ? WifiOff : result.ok ? CircleCheck : CircleX
          const detailHref = getDashboardLinkDetailUrl(result.slug)
          const isSelected = Boolean(selectedSlugs?.has(result.slug))
          return (
            <TableRow
              key={`${result.slug}-${result.status}-${result.checkedAt}-${index}`}
              data-state={isSelected ? 'selected' : undefined}
            >
              {selectable ? (
                <TableCell>
                  <Checkbox
                    checked={isSelected}
                    disabled={selectionDisabled}
                    aria-label={t('check.batch.select_row', { slug: result.slug })}
                    onCheckedChange={() => onToggleSlug?.(result.slug)}
                  />
                </TableCell>
              ) : null}
              <TableCell>
                <a
                  href={detailHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={t('check.actions.detail')}
                  className="block w-fit max-w-full truncate font-mono font-medium hover:underline"
                >
                  <span dir="ltr">{result.slug}</span>
                </a>
                <a
                  href={result.url}
                  target="_blank"
                  rel="nofollow noopener noreferrer"
                  title={result.url}
                  className="inline-flex max-w-full items-center gap-1 text-xs text-muted-foreground hover:underline"
                >
                  <span dir="ltr" className="truncate">
                    {result.url}
                  </span>
                  <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
                </a>
                {!result.skipped && result.error ? (
                  <p className="text-xs wrap-anywhere whitespace-normal text-destructive">
                    {result.error}
                  </p>
                ) : null}
              </TableCell>
              <TableCell>
                <div className="flex flex-wrap items-center gap-1.5">
                  {!result.skipped && result.status > 0 ? (
                    <span className="font-mono tabular-nums">{result.status}</span>
                  ) : null}
                  <Badge variant={variant} className="max-w-full">
                    {result.skipped ? null : <Icon aria-hidden="true" />}
                    <span className="truncate" title={t(getLinkCheckResultLabelKey(result))}>
                      {t(getLinkCheckResultLabelKey(result))}
                    </span>
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground tabular-nums @2xl:hidden">
                  {duration}
                </p>
              </TableCell>
              <TableCell className="hidden text-end tabular-nums @2xl:table-cell">
                {duration}
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}
