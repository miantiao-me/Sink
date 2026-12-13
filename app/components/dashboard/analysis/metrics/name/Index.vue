<script setup lang="ts">
defineProps<{
  name: string
  type: string
}>()

const analysisStore = useDashboardAnalysisStore()
const locale = useI18n().locale

function formatName(name: string, type: string): string {
  if (!name)
    return name

  if (type === 'country')
    return `${getFlag(name)} ${getRegionName(name, locale.value)}`

  if (type === 'language')
    return getLanguageName(name, locale.value)

  return name
}
</script>

<template>
  <div class="w-full min-w-0 text-left">
    <Button
      v-if="type === 'utm_source' || type === 'utm_campaign'"
      variant="link"
      class="max-w-full"
      :aria-label="`${$t(`dashboard.metrics.${type}`)}: ${name || $t('dashboard.none')}`"
      @click="analysisStore.updateFilter(type, name)"
    >
      <span class="truncate">{{ name || $t('dashboard.none') }}</span>
    </Button>
    <DashboardAnalysisMetricsNameReferer
      v-else-if="name && type === 'referer'"
      :name="name"
    />
    <DashboardAnalysisMetricsNameSlug
      v-else-if="name && type === 'slug'"
      :name="name"
    />
    <DashboardAnalysisMetricsNameIcon
      v-else-if="name && ['os', 'browser', 'browserType', 'device', 'deviceType'].includes(type)"
      :name="name"
      :type="type"
    />
    <div
      v-else
      class="w-full wrap-break-word"
    >
      {{ formatName(name, type) || $t('dashboard.none') }}
    </div>
  </div>
</template>
