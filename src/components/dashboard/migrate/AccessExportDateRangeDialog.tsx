import type { DateRange } from 'react-day-picker'
import { useTranslation } from 'react-i18next'

import { ResponsiveModal } from '@/components/ResponsiveModal'
import { Calendar } from '@/components/ui/calendar'
import { useMediaQuery } from '@/hooks/use-media-query'

export interface AccessExportDateRangeDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  range?: DateRange
  onSelect: (range: DateRange) => void
}

export function AccessExportDateRangeDialog({
  open,
  onOpenChange,
  range,
  onSelect,
}: AccessExportDateRangeDialogProps) {
  const { t } = useTranslation()
  const showTwoMonths = useMediaQuery('(min-width: 768px)', true)

  return (
    <ResponsiveModal
      open={open}
      onOpenChange={onOpenChange}
      title={t('dashboard.date_picker.custom_title')}
      contentClass="w-[calc(100vw-2rem)] overflow-x-hidden md:w-auto md:max-w-2xl"
    >
      <div className="flex justify-center">
        <Calendar
          mode="range"
          selected={range}
          numberOfMonths={showTwoMonths ? 2 : 1}
          disabled={(date) => date > new Date()}
          onSelect={(nextRange) => {
            if (nextRange) onSelect(nextRange)
          }}
        />
      </div>
    </ResponsiveModal>
  )
}
