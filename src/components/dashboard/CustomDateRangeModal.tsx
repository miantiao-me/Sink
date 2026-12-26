import { arSA, de, enUS, fr, id, it, ja, ko, pt, ptBR, vi, zhCN, zhTW } from 'date-fns/locale'
import { useState } from 'react'
import type { DateRange, Locale } from 'react-day-picker'
import { useTranslation } from 'react-i18next'

import { matchSupportedLocale, type LocaleCode } from '#shared/config/locales'
import { ResponsiveModal } from '@/components/ResponsiveModal'
import { Calendar } from '@/components/ui/calendar'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useMediaQuery } from '@/hooks/use-media-query'
import { date2unix } from '@/lib/time'

const calendarLocales: Record<LocaleCode, Locale> = {
  'en-US': enUS,
  'zh-CN': zhCN,
  'zh-TW': zhTW,
  'ja-JP': ja,
  'ko-KR': ko,
  'de-DE': de,
  'fr-FR': fr,
  'id-ID': id,
  'it-IT': it,
  'pt-BR': ptBR,
  'pt-PT': pt,
  'vi-VN': vi,
  'ar-SA': arSA,
}

export interface CustomDateRangeModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (range: [number, number]) => void
}

export function CustomDateRangeModal({ open, onOpenChange, onSelect }: CustomDateRangeModalProps) {
  const { t, i18n } = useTranslation()
  const showTwoMonths = useMediaQuery('(min-width: 768px)', true)
  const locale = calendarLocales[matchSupportedLocale(i18n.language) ?? 'en-US']
  const [dateRange, setDateRange] = useState<DateRange | undefined>()

  const isFutureDate = (date: Date) => date > new Date()

  const handleOpenChange = (next: boolean) => {
    if (!next) setDateRange(undefined)
    onOpenChange(next)
  }

  const applyRange = (from: Date, to: Date) => {
    onSelect([date2unix(from, 'start'), date2unix(to, 'end')])
    handleOpenChange(false)
  }

  return (
    <ResponsiveModal
      open={open}
      onOpenChange={handleOpenChange}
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
            locale={locale}
            onSelect={(date) => {
              if (date) applyRange(date, date)
            }}
            disabled={isFutureDate}
          />
        </TabsContent>
        <TabsContent value="range" className="flex justify-center pt-2">
          <Calendar
            mode="range"
            min={1}
            locale={locale}
            selected={dateRange}
            onSelect={(range) => {
              setDateRange(range)
              if (range?.from && range.to) applyRange(range.from, range.to)
            }}
            numberOfMonths={showTwoMonths ? 2 : 1}
            disabled={isFutureDate}
          />
        </TabsContent>
      </Tabs>
    </ResponsiveModal>
  )
}
