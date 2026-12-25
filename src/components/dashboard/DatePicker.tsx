import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useAnalysisStore } from '@/stores/useAnalysisStore'

import { CustomDateRangeModal } from './CustomDateRangeModal'
import { DatePresetSelect } from './DatePresetSelect'

export function DatePicker() {
  const { t } = useTranslation()
  const datePreset = useAnalysisStore((state) => state.datePreset)
  const dateRange = useAnalysisStore((state) => state.dateRange)
  const selectPreset = useAnalysisStore((state) => state.selectPreset)
  const setCustomDateRange = useAnalysisStore((state) => state.setCustomDateRange)
  const [customOpen, setCustomOpen] = useState(false)

  return (
    <>
      <DatePresetSelect
        ariaLabel={t('dashboard.date_range')}
        datePreset={datePreset}
        startAt={dateRange.startAt}
        endAt={dateRange.endAt}
        onSelectPreset={selectPreset}
        onSelectCustom={() => setCustomOpen(true)}
      />

      <CustomDateRangeModal
        open={customOpen}
        onOpenChange={setCustomOpen}
        onSelect={([startAt, endAt]) => setCustomDateRange(startAt, endAt)}
      />
    </>
  )
}
