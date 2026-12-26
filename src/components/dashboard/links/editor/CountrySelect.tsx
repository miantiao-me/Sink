import { Check, ChevronsUpDown } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { getFlag } from '#shared/utils/flag'
import { SearchPanelInput } from '@/components/dashboard/SearchPanelInput'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { getCountryCodes, getRegionName } from '@/lib/intl'
import { cn } from '@/lib/utils'

export interface CountrySelectProps {
  id: string
  value?: string
  onChange: (code: string) => void
  placeholder?: string
  searchPlaceholder?: string
  emptyText?: string
  disabled?: boolean
}

export function CountrySelect({
  id,
  value = '',
  onChange,
  placeholder = 'Select country',
  searchPlaceholder = 'Search country...',
  emptyText = 'No country found.',
  disabled = false,
}: CountrySelectProps) {
  const { i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')

  const selectedCode = value.trim().toUpperCase()
  const countries = useMemo(
    () =>
      getCountryCodes()
        .map((code) => ({
          code,
          flag: getFlag(code),
          name: getRegionName(code, i18n.language),
        }))
        .sort((a, b) => a.name.localeCompare(b.name, i18n.language)),
    [i18n.language],
  )

  const filteredCountries = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return countries
    return countries.filter(
      (country) =>
        country.name.toLowerCase().includes(query) || country.code.toLowerCase().includes(query),
    )
  }, [countries, search])

  const selectedCountry = countries.find((country) => country.code === selectedCode)

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen)
        if (!nextOpen) setSearch('')
      }}
    >
      <PopoverTrigger
        render={
          <Button
            id={id}
            type="button"
            variant="outline"
            aria-expanded={open}
            aria-haspopup="listbox"
            aria-label={placeholder}
            disabled={disabled}
            className="w-full justify-between px-3"
          >
            <span
              className={cn(
                'flex min-w-0 flex-1 items-center gap-2 text-start',
                !selectedCountry && 'text-muted-foreground',
              )}
            >
              {selectedCountry?.flag ? (
                <span aria-hidden="true" className="shrink-0">
                  {selectedCountry.flag}
                </span>
              ) : null}
              <span className="truncate">
                {selectedCountry
                  ? `${selectedCountry.name} (${selectedCountry.code})`
                  : placeholder}
              </span>
            </span>
            <ChevronsUpDown aria-hidden="true" className="ms-2 size-4 shrink-0 opacity-50" />
          </Button>
        }
      />
      <PopoverContent
        className="w-(--anchor-width) min-w-64 gap-0 overflow-hidden p-0"
        align="start"
      >
        <SearchPanelInput
          value={search}
          onValueChange={setSearch}
          bordered
          aria-label={searchPlaceholder}
          placeholder={searchPlaceholder}
        />
        <div className="max-h-60 overflow-y-auto p-1">
          {filteredCountries.length === 0 ? (
            <div className="py-6 text-center text-sm text-muted-foreground">{emptyText}</div>
          ) : (
            filteredCountries.map((country) => (
              <button
                key={country.code}
                type="button"
                onClick={() => {
                  onChange(country.code)
                  setOpen(false)
                  setSearch('')
                }}
                className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-start text-sm outline-none hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent"
              >
                <Check
                  aria-hidden="true"
                  className={cn(
                    'size-4 shrink-0',
                    selectedCode === country.code ? 'opacity-100' : 'opacity-0',
                  )}
                />
                {country.flag ? (
                  <span aria-hidden="true" className="w-5 shrink-0 text-center">
                    {country.flag}
                  </span>
                ) : null}
                <span className="min-w-0 flex-1 truncate">{country.name}</span>
                <span className="ms-auto text-xs text-muted-foreground">{country.code}</span>
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
