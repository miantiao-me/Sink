import { useTranslation } from 'react-i18next'

import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { RealtimeWindow } from '@/lib/dashboard-query'
import { isRealtimeWindow } from '@/lib/dashboard-query'
import { useRealtimeStore } from '@/stores/useRealtimeStore'

const WINDOW_LABEL_KEYS: Record<RealtimeWindow, string> = {
  'last-5m': 'dashboard.time_picker.last_5m',
  'last-10m': 'dashboard.time_picker.last_10m',
  'last-30m': 'dashboard.time_picker.last_30m',
  'last-1h': 'dashboard.time_picker.last_1h',
  'last-6h': 'dashboard.time_picker.last_6h',
  'last-12h': 'dashboard.time_picker.last_12h',
  'last-24h': 'dashboard.time_picker.last_24h',
  today: 'dashboard.time_picker.today',
}

export function TimePicker() {
  const { t } = useTranslation()
  const timeName = useRealtimeStore((state) => state.timeName)
  const selectPreset = useRealtimeStore((state) => state.selectPreset)

  return (
    <Select
      value={timeName}
      onValueChange={(value) => {
        if (isRealtimeWindow(value)) selectPreset(value)
      }}
    >
      <SelectTrigger aria-label={t('dashboard.realtime.time_range_label')}>
        <SelectValue>
          <span className="truncate">{t(WINDOW_LABEL_KEYS[timeName])}</span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="last-5m">{t('dashboard.time_picker.last_5m')}</SelectItem>
        <SelectItem value="last-10m">{t('dashboard.time_picker.last_10m')}</SelectItem>
        <SelectItem value="last-30m">{t('dashboard.time_picker.last_30m')}</SelectItem>
        <SelectItem value="last-1h">{t('dashboard.time_picker.last_1h')}</SelectItem>
        <SelectItem value="last-6h">{t('dashboard.time_picker.last_6h')}</SelectItem>
        <SelectItem value="last-12h">{t('dashboard.time_picker.last_12h')}</SelectItem>
        <SelectItem value="last-24h">{t('dashboard.time_picker.last_24h')}</SelectItem>
        <SelectSeparator />
        <SelectItem value="today">{t('dashboard.time_picker.today')}</SelectItem>
      </SelectContent>
    </Select>
  )
}
