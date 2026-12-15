<script setup lang="ts">
import type { AcceptableValue } from 'reka-ui'
import type { HTMLAttributes } from 'vue'
import { parseConfiguredDomains } from '#shared/utils/domain'
import { cn } from '@/lib/utils'

const props = defineProps<{
  modelValue?: string
  ariaLabel?: string
  placeholder?: string
  allLabel?: string
  triggerClass?: HTMLAttributes['class']
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string | undefined]
}>()

const allDomainsValue = '__sink_all_domains__'
const configuredDomains = parseConfiguredDomains(useRuntimeConfig().public.domains)

const domainOptions = computed(() => {
  if (props.modelValue && !configuredDomains.includes(props.modelValue))
    return [props.modelValue, ...configuredDomains]
  return configuredDomains
})

function handleSelect(value: AcceptableValue) {
  emit('update:modelValue', typeof value === 'string' && value !== allDomainsValue ? value : undefined)
}
</script>

<template>
  <Select
    v-if="domainOptions.length"
    :model-value="modelValue ?? allDomainsValue"
    @update:model-value="handleSelect"
  >
    <SelectTrigger
      :class="cn(`
        w-full
        sm:w-44
      `, triggerClass)"
      :aria-label="ariaLabel ?? $t('dashboard.domain_filter_label')"
    >
      <SelectValue :placeholder="placeholder ?? allLabel ?? $t('dashboard.all_domains')" />
    </SelectTrigger>
    <SelectContent>
      <SelectItem :value="allDomainsValue">
        {{ allLabel ?? $t('dashboard.all_domains') }}
      </SelectItem>
      <SelectItem v-for="domain in domainOptions" :key="domain" :value="domain">
        <span class="truncate">{{ domain }}</span>
      </SelectItem>
    </SelectContent>
  </Select>
</template>
