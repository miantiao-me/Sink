import { pick } from 'es-toolkit'
import { ListFilter, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { exclusionKeys, type MetricField, trafficOptions } from '#shared/schemas/analytics'
import type { UnixRange } from '#shared/utils/analytics-range'
import { parseMetricValues, serializeMetricValues } from '#shared/utils/metric-values'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Sheet, SheetTrigger, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { useAnalysisMetrics } from '@/hooks/use-analysis-queries'
import { useMediaQuery } from '@/hooks/use-media-query'
import { ANALYSIS_DIMENSION_KEYS, isUtmDimension } from '@/lib/dashboard-query'
import { formatMetricLabel } from '@/lib/geo-chart'
import { cn } from '@/lib/utils'
import type { AnalysisFilters } from '@/stores/useAnalysisStore'

const fields = Object.keys(exclusionKeys) as MetricField[]
const pickerFields = fields.filter((field) => field !== 'slug' && field !== 'domain')
interface Props {
  sticky?: boolean
  range: UnixRange
  filters: AnalysisFilters
  linkId?: string
  onChange: (filters: AnalysisFilters) => void
}

function values(field: string, value: string | undefined) {
  if (value === undefined) return []
  return isUtmDimension(field) ? [value] : parseMetricValues(value)
}

function DimensionPicker({ range, filters, linkId, onChange }: Props) {
  const { t, i18n } = useTranslation()
  const [field, setField] = useState<MetricField>('country')
  const [search, setSearch] = useState('')
  const [draft, setDraft] = useState(filters)
  const excluded = exclusionKeys[field]
  const [exclude, setExclude] = useState(filters.excludeCountry !== undefined)
  const key = exclude ? excluded : field
  const selected = values(field, draft[key])
  const scope = { ...draft }
  delete scope[field]
  delete scope[excluded]
  const query = useAnalysisMetrics(field, range, scope, {
    linkId,
    queryKeyPrefix: 'filter-options',
  })
  const loading = query.isPending || query.isPlaceholderData
  const format = (value: string) =>
    formatMetricLabel(value, field, i18n.language, t('dashboard.none'))
  const options = Array.from(
    new Set([
      ...values(field, filters[field] ?? filters[excluded]),
      ...selected,
      ...(query.isPlaceholderData ? [] : (query.data ?? [])).map((row) => row.name),
    ]),
  ).filter((value) =>
    (format(value) + ' ' + value).toLowerCase().includes(search.trim().toLowerCase()),
  )
  function changeValues(next: string[], negative: boolean) {
    const updated = { ...draft }
    delete updated[field]
    delete updated[excluded]
    if (next.length) updated[negative ? excluded : field] = serializeMetricValues(field, next)
    setDraft(updated)
  }
  return (
    <div className="flex min-h-0 flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Select
          value={field}
          onValueChange={(value) => {
            if (value) {
              setField(value)
              setSearch('')
              setExclude(draft[exclusionKeys[value]] !== undefined)
            }
          }}
        >
          <SelectTrigger aria-label={t('dashboard.filters')}>
            <SelectValue>{t('dashboard.metrics.' + field)}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {pickerFields.map((item) => (
              <SelectItem key={item} value={item}>
                {t('dashboard.metrics.' + item)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={exclude ? 'exclude' : 'include'}
          onValueChange={(value) => {
            if (value) {
              setExclude(value === 'exclude')
              changeValues(selected, value === 'exclude')
            }
          }}
        >
          <SelectTrigger aria-label={t('dashboard.include') + ' / ' + t('dashboard.exclude')}>
            <SelectValue>{t(exclude ? 'dashboard.exclude' : 'dashboard.include')}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {['include', 'exclude'].map((item) => (
              <SelectItem key={item} value={item}>
                {t('dashboard.' + item)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Input
        type="search"
        aria-label={t('common.search')}
        placeholder={t('common.search')}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <div className="h-56 min-h-16 overflow-y-auto overscroll-contain" aria-busy={loading}>
        {loading ? (
          <div>
            <output className="sr-only">{t('dashboard.loading')}</output>
            {['w-24', 'w-16', 'w-28', 'w-20', 'w-24', 'w-16'].map((width, index) => (
              <div key={index} aria-hidden="true" className="flex h-9 items-center gap-3 px-3">
                <Skeleton className="size-4 motion-reduce:animate-none" />
                <Skeleton className={cn('h-3 motion-reduce:animate-none', width)} />
              </div>
            ))}
          </div>
        ) : query.isError ? (
          <div
            role="alert"
            className="flex h-full flex-col items-center justify-center gap-2 text-sm text-muted-foreground"
          >
            {t('dashboard.stats_error')}
            <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()}>
              {t('common.try_again')}
            </Button>
          </div>
        ) : options.length ? (
          options.map((value) => (
            <label key={value} className="flex cursor-pointer items-center gap-3 px-3 py-2">
              <Checkbox
                checked={selected.includes(value)}
                onCheckedChange={(checked) =>
                  changeValues(
                    checked
                      ? isUtmDimension(field)
                        ? [value]
                        : [...selected, value]
                      : selected.filter((v) => v !== value),
                    exclude,
                  )
                }
              />
              <span className="min-w-0 break-all">{format(value)}</span>
            </label>
          ))
        ) : (
          <output className="flex h-full items-center justify-center text-sm text-muted-foreground">
            {t('dashboard.no_data')}
          </output>
        )}
      </div>
      <div className="flex flex-wrap justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setDraft(pick(filters, ['slug', 'domain', 'trafficType']))
            setSearch('')
            setExclude(false)
          }}
        >
          {t('dashboard.reset')}
        </Button>
        <Button type="button" onClick={() => onChange(draft)}>
          {t('dashboard.apply')}
        </Button>
      </div>
    </div>
  )
}

export function AnalyticsFilters(props: Props) {
  const { filters, onChange, sticky } = props
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const desktop = useMediaQuery('(min-width: 640px)', true)
  const trigger = (
    <Button type="button" variant="outline">
      <ListFilter />
      {t('dashboard.filters')}
    </Button>
  )
  const content = open ? (
    <DimensionPicker
      {...props}
      onChange={(next) => {
        onChange(next)
        setOpen(false)
      }}
    />
  ) : null
  const active = ANALYSIS_DIMENSION_KEYS.filter(
    (key) => key !== 'trafficType' && filters[key] !== undefined,
  )
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-2',
        sticky &&
          'sticky -top-4 z-20 -mx-4 -mt-4 max-h-[max(5rem,30dvh)] shrink-0 overflow-y-auto border-b bg-background px-4 py-3',
      )}
    >
      <Select
        value={filters.trafficType ?? 'regular'}
        onValueChange={(value) => {
          if (!value) return
          const next = { ...filters }
          if (value === 'regular') delete next.trafficType
          else next.trafficType = value
          onChange(next)
        }}
      >
        <SelectTrigger aria-label={t('dashboard.traffic')}>
          <SelectValue>{t('dashboard.' + (filters.trafficType ?? 'regular'))}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {trafficOptions.map((item) => (
            <SelectItem key={item} value={item}>
              {t('dashboard.' + item)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {desktop ? (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger render={trigger} />
          <PopoverContent
            align="start"
            className="max-h-[var(--available-height)] w-80 overflow-y-auto"
          >
            {content}
          </PopoverContent>
        </Popover>
      ) : (
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger render={trigger} />
          <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto">
            <SheetHeader>
              <SheetTitle>{t('dashboard.filters')}</SheetTitle>
            </SheetHeader>
            <div className="px-4 pb-6">{content}</div>
          </SheetContent>
        </Sheet>
      )}
      {active.map((key) => {
        const negative = fields.find((item) => exclusionKeys[item] === key)
        const field = negative ?? key
        const text = values(field, filters[key])
          .map((value) => formatMetricLabel(value, field, i18n.language, t('dashboard.none')))
          .join(', ')
        const label =
          (negative ? t('dashboard.exclude') + ' ' : '') +
          t('dashboard.metrics.' + field) +
          ' · ' +
          text
        return (
          <Button
            type="button"
            key={key}
            variant="secondary"
            size="sm"
            title={label}
            aria-label={t('dashboard.clear_selection') + ' ' + label}
            onClick={() => {
              const next = { ...filters }
              delete next[key]
              onChange(next)
            }}
          >
            <span className="max-w-[min(12rem,55vw)] truncate">{label}</span>
            <X />
          </Button>
        )
      })}
      {active.length > 1 ? (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => onChange(pick(filters, ['slug', 'domain', 'trafficType']))}
        >
          {t('dashboard.clear_selection')}
        </Button>
      ) : null}
    </div>
  )
}
