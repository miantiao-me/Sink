import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { AnalysisDatePreset } from '@/lib/dashboard-query'
import { isAnalysisDatePreset } from '@/lib/dashboard-query'
import { shortDate } from '@/lib/time'
import { useAnalysisStore } from '@/stores/useAnalysisStore'

import { CustomDateRangeModal } from './CustomDateRangeModal'

const PRESET_LABEL_KEYS: Record<AnalysisDatePreset, string> = {
  today: 'dashboard.date_picker.today',
  'last-24h': 'dashboard.date_picker.last_24h',
  'this-week': 'dashboard.date_picker.this_week',
  'last-7d': 'dashboard.date_picker.last_7d',
  'this-month': 'dashboard.date_picker.this_month',
  'last-30d': 'dashboard.date_picker.last_30d',
  'last-90d': 'dashboard.date_picker.last_90d',
}

export function DatePicker() {
  const { t, i18n } = useTranslation()
  const datePreset = useAnalysisStore((state) => state.datePreset)
  const dateRange = useAnalysisStore((state) => state.dateRange)
  const selectPreset = useAnalysisStore((state) => state.selectPreset)
  const setCustomDateRange = useAnalysisStore((state) => state.setCustomDateRange)
  const [customOpen, setCustomOpen] = useState(false)

  const handlePresetChange = (value: string | null) => {
    if (value === 'custom') {
      setCustomOpen(true)
      return
    }
    if (isAnalysisDatePreset(value)) selectPreset(value)
  }

  const triggerText = datePreset
    ? t(PRESET_LABEL_KEYS[datePreset])
    : `${shortDate(dateRange.startAt, i18n.language)} - ${shortDate(dateRange.endAt, i18n.language)}`

  return (
    <>
      <Select value={datePreset ?? 'custom'} onValueChange={handlePresetChange}>
        <SelectTrigger aria-label={t('dashboard.date_range')}>
          <SelectValue>
            <span className="truncate tabular-nums">{triggerText}</span>
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="today">{t('dashboard.date_picker.today')}</SelectItem>
          <SelectItem value="last-24h">{t('dashboard.date_picker.last_24h')}</SelectItem>
          <SelectSeparator />
          <SelectItem value="this-week">{t('dashboard.date_picker.this_week')}</SelectItem>
          <SelectItem value="last-7d">{t('dashboard.date_picker.last_7d')}</SelectItem>
          <SelectSeparator />
          <SelectItem value="this-month">{t('dashboard.date_picker.this_month')}</SelectItem>
          <SelectItem value="last-30d">{t('dashboard.date_picker.last_30d')}</SelectItem>
          <SelectSeparator />
          <SelectItem value="last-90d">{t('dashboard.date_picker.last_90d')}</SelectItem>
          <SelectSeparator />
          <SelectItem value="custom">{t('dashboard.date_picker.custom')}</SelectItem>
        </SelectContent>
      </Select>

      <CustomDateRangeModal
        open={customOpen}
        onOpenChange={setCustomOpen}
        onSelect={([startAt, endAt]) => setCustomDateRange(startAt, endAt)}
      />
    </>
  )
}
