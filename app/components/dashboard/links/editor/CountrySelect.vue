<script setup lang="ts">
import { Check, ChevronsUpDown } from '@lucide/vue'
import { cn } from '@/lib/utils'

const props = withDefaults(defineProps<{
  id: string
  modelValue?: string
  placeholder?: string
  searchPlaceholder?: string
  emptyText?: string
  disabled?: boolean
}>(), {
  modelValue: '',
  placeholder: 'Select country',
  searchPlaceholder: 'Search country...',
  emptyText: 'No country found.',
  disabled: false,
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const { locale } = useI18n()
const open = ref(false)

const selectedCode = computed(() => props.modelValue.trim().toUpperCase())
const countries = computed(() => getCountryCodes()
  .map(code => ({
    code,
    flag: getFlag(code),
    name: getRegionName(code, locale.value),
  }))
  .sort((a, b) => a.name.localeCompare(b.name, locale.value)))
const selectedCountry = computed(() => countries.value.find(country => country.code === selectedCode.value))

function selectCountry(code: string) {
  emit('update:modelValue', code)
  open.value = false
}
</script>

<template>
  <Popover v-model:open="open">
    <PopoverTrigger as-child>
      <Button
        :id="id"
        type="button"
        variant="outline"
        role="combobox"
        :aria-expanded="open"
        :aria-label="placeholder"
        :disabled="disabled"
        class="w-full justify-between px-3"
      >
        <span
          :class="cn(
            'flex min-w-0 flex-1 items-center gap-2 text-start',
            !selectedCountry && 'text-muted-foreground',
          )"
        >
          <span v-if="selectedCountry?.flag" aria-hidden="true" class="shrink-0">
            {{ selectedCountry.flag }}
          </span>
          <span class="truncate">
            {{ selectedCountry ? `${selectedCountry.name} (${selectedCountry.code})` : placeholder }}
          </span>
        </span>
        <ChevronsUpDown
          aria-hidden="true" class="ms-2 size-4 shrink-0 opacity-50"
        />
      </Button>
    </PopoverTrigger>
    <PopoverContent class="min-w-(--radix-popper-anchor-width) p-0" align="start">
      <Command>
        <CommandInput :aria-label="searchPlaceholder" :placeholder="searchPlaceholder" />
        <CommandEmpty>{{ emptyText }}</CommandEmpty>
        <CommandList>
          <CommandGroup>
            <CommandItem
              v-for="country in countries"
              :key="country.code"
              :value="`${country.name} ${country.code}`"
              @select="selectCountry(country.code)"
            >
              <Check
                aria-hidden="true"
                :class="cn(
                  'size-4 shrink-0',
                  selectedCode === country.code ? 'opacity-100' : 'opacity-0',
                )"
              />
              <span
                v-if="country.flag" aria-hidden="true" class="
                  w-5 shrink-0 text-center
                "
              >
                {{ country.flag }}
              </span>
              <span class="min-w-0 flex-1 truncate">
                {{ country.name }}
              </span>
              <span class="ms-auto text-xs text-muted-foreground">
                {{ country.code }}
              </span>
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>
    </PopoverContent>
  </Popover>
</template>
