import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { parseConfiguredDomains } from '#shared/utils/domain'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { useRuntimeConfigStore } from '@/stores/useRuntimeConfigStore'

const ALL_DOMAINS_VALUE = '__sink_all_domains__'

export interface DomainFilterProps {
  id?: string
  value?: string
  onChange: (value: string | undefined) => void
  ariaLabel?: string
  ariaDescribedby?: string
  placeholder?: string
  allLabel?: string
  triggerClass?: string
}

export function DomainFilter({
  id,
  value,
  onChange,
  ariaLabel,
  ariaDescribedby,
  placeholder,
  allLabel,
  triggerClass,
}: DomainFilterProps) {
  const { t } = useTranslation()
  const domains = useRuntimeConfigStore((state) => state.config.domains)

  const domainOptions = useMemo(() => {
    const configured = parseConfiguredDomains(domains)
    if (value && !configured.includes(value)) return [value, ...configured]
    return configured
  }, [domains, value])

  if (!domainOptions.length) return null

  const resolvedAllLabel = allLabel ?? t('dashboard.all_domains')
  const selectedValue = value ?? ALL_DOMAINS_VALUE
  const displayLabel = value || placeholder || resolvedAllLabel

  return (
    <Select
      value={selectedValue}
      onValueChange={(nextValue) => {
        onChange(
          typeof nextValue === 'string' && nextValue !== ALL_DOMAINS_VALUE ? nextValue : undefined,
        )
      }}
    >
      <SelectTrigger
        id={id}
        className={cn('w-full sm:w-44', triggerClass)}
        aria-label={ariaDescribedby ? undefined : (ariaLabel ?? t('dashboard.domain_filter_label'))}
        aria-describedby={ariaDescribedby}
      >
        <SelectValue>
          <span className="truncate">{displayLabel}</span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL_DOMAINS_VALUE}>{resolvedAllLabel}</SelectItem>
        {domainOptions.map((domain) => (
          <SelectItem key={domain} value={domain}>
            <span dir="ltr" className="truncate rtl:text-right">
              {domain}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
