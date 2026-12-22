import { useState } from 'react'
import type { DateRange } from 'react-day-picker'
import { useTranslation } from 'react-i18next'

import { ResponsiveModal } from '@/components/ResponsiveModal'
import { Calendar } from '@/components/ui/calendar'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useMediaQuery } from '@/hooks/use-media-query'
import { date2unix } from '@/lib/time'

export interface CustomDateRangeModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (range: [number, number]) => void
}

export function CustomDateRangeModal({ open, onOpenChange, onSelect }: CustomDateRangeModalProps) {
  const { t } = useTranslation()
  const isDesktop = useMediaQuery('(min-width: 640px)', true)
  const [singleDate, setSingleDate] = useState<Date | undefined>()
  const [dateRange, setDateRange] = useState<DateRange | undefined>()

  const isFutureDate = (date: Date) => date > new Date()

  const handleSelectSingle = (date: Date | undefined) => {
    setSingleDate(date)
    if (!date) return
    onSelect([date2unix(date, 'start'), date2unix(date, 'end')])
    onOpenChange(false)
    setSingleDate(undefined)
  }

  const handleSelectRange = (range: DateRange | undefined) => {
    setDateRange(range)
    if (!range?.from || !range?.to) return
    onSelect([date2unix(range.from, 'start'), date2unix(range.to, 'end')])
    onOpenChange(false)
    setDateRange(undefined)
  }

  return (
    <ResponsiveModal
      open={open}
      onOpenChange={onOpenChange}
      title={t('dashboard.date_picker.custom_title')}
      contentClass="w-[calc(100vw-2rem)] overflow-x-hidden sm:w-auto md:max-w-2xl"
    >
      <Tabs defaultValue="range">
        <div className="flex justify-center">
          <TabsList>
            <TabsTrigger value="date">{t('dashboard.date_picker.single_date')}</TabsTrigger>
            <TabsTrigger value="range">{t('dashboard.date_picker.date_range')}</TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="date" className="flex justify-center pt-2">
          <Calendar
            mode="single"
            selected={singleDate}
            onSelect={handleSelectSingle}
            disabled={isFutureDate}
          />
        </TabsContent>
        <TabsContent value="range" className="flex justify-center pt-2">
          <Calendar
            mode="range"
            selected={dateRange}
            onSelect={handleSelectRange}
            numberOfMonths={isDesktop ? 2 : 1}
            disabled={isFutureDate}
          />
        </TabsContent>
      </Tabs>
    </ResponsiveModal>
  )
}
