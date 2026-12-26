import { CircleCheck, CircleX, ExternalLink, WifiOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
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
  const selectable = Boolean(selectedSlugs && onToggleSlug && onToggleAll)
  const visibleSlugs = results.map((item) => item.slug)
  const allVisibleSelected =
    selectable && visibleSlugs.length > 0 && visibleSlugs.every((slug) => selectedSlugs!.has(slug))
  const someVisibleSelected =
    selectable && visibleSlugs.some((slug) => selectedSlugs!.has(slug)) && !allVisibleSelected

  return (
    <div className="overflow-x-auto">
      <Table className="min-w-6xl table-fixed">
        <TableHeader>
          <TableRow>
            {selectable ? (
              <TableHead className="w-10">
                <Checkbox
                  checked={allVisibleSelected}
                  indeterminate={someVisibleSelected}
                  disabled={selectionDisabled || visibleSlugs.length === 0}
                  aria-label={t('check.batch.select_all')}
                  onCheckedChange={(checked) => onToggleAll?.(visibleSlugs, checked === true)}
                />
              </TableHead>
            ) : null}
            <TableHead className="w-40">{t('check.table.slug')}</TableHead>
            <TableHead className="w-96">{t('check.table.url')}</TableHead>
            <TableHead className="w-24">{t('check.table.status')}</TableHead>
            <TableHead className="w-40">{t('check.table.result')}</TableHead>
            <TableHead className="w-28">{t('check.table.duration')}</TableHead>
            <TableHead className="w-80">{t('check.table.error')}</TableHead>
            <TableHead className="w-56 text-end">{t('check.table.action')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {results.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={selectable ? 8 : 7}
                className="h-24 text-center text-muted-foreground"
              >
                {emptyMessage}
              </TableCell>
            </TableRow>
          ) : (
            results.map((result, index) => {
              const variant = getResultVariant(result)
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
                  <TableCell className="font-mono font-medium">
                    <div dir="ltr" className="truncate rtl:text-right" title={result.slug}>
                      {result.slug}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div
                      dir="ltr"
                      className="max-h-20 overflow-hidden break-all rtl:text-right"
                      title={result.url}
                    >
                      {result.url}
                    </div>
                  </TableCell>
                  <TableCell className="font-mono tabular-nums">
                    {result.skipped ? '—' : <Badge variant={variant}>{result.status}</Badge>}
                  </TableCell>
                  <TableCell>
                    <Badge variant={variant}>
                      {result.skipped ? null : result.status === 0 ? (
                        <WifiOff aria-hidden="true" className="size-3.5" />
                      ) : result.ok ? (
                        <CircleCheck aria-hidden="true" className="size-3.5" />
                      ) : (
                        <CircleX aria-hidden="true" className="size-3.5" />
                      )}
                      {t(getLinkCheckResultLabelKey(result))}
                    </Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums">
                    {t('check.duration_ms', { duration: result.duration })}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    <div
                      className="max-h-20 overflow-hidden break-all"
                      title={result.skipped ? undefined : result.error}
                    >
                      {result.skipped ? '—' : result.error || '—'}
                    </div>
                  </TableCell>
                  <TableCell className="text-end">
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        nativeButton={false}
                        render={
                          <a
                            href={result.url}
                            target="_blank"
                            rel="nofollow noopener noreferrer"
                            aria-label={t('check.actions.original')}
                          />
                        }
                      >
                        <ExternalLink aria-hidden="true" className="size-4" />
                        {t('check.actions.original')}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        nativeButton={false}
                        render={
                          <a
                            href={detailHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={t('check.actions.detail')}
                          />
                        }
                      >
                        <ExternalLink aria-hidden="true" className="size-4" />
                        {t('check.actions.detail')}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              )
            })
          )}
        </TableBody>
      </Table>
    </div>
  )
}
