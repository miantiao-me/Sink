<script setup lang="ts">
import type { Link } from '@/types'

withDefaults(defineProps<{
  link?: Link | null
}>(), {
  link: null,
})

const analysisStore = useDashboardAnalysisStore()
const utmFields = ['utm_source', 'utm_campaign'] as const
const activeUtmFields = computed(() => utmFields.filter(field => analysisStore.filters[field] !== undefined))
</script>

<template>
  <h2 v-if="link" class="text-xl/10 font-bold">
    {{ $t('dashboard.stats', { slug: link.slug }) }}
  </h2>
  <div
    v-if="activeUtmFields.length"
    class="flex flex-wrap items-center gap-x-4 gap-y-2"
  >
    <div
      v-for="field in activeUtmFields"
      :key="field"
      class="flex max-w-full min-w-0 items-center gap-2"
    >
      <Badge variant="secondary" class="min-w-0">
        <span class="truncate">{{ $t(`dashboard.metrics.${field}`) }}: {{ analysisStore.filters[field] || $t('dashboard.none') }}</span>
      </Badge>
      <Button variant="ghost" size="sm" :aria-label="`${$t('dashboard.clear_selection')} ${$t(`dashboard.metrics.${field}`)}`" @click="analysisStore.clearUtmFilter(field)">
        {{ $t('dashboard.clear_selection') }}
      </Button>
    </div>
  </div>
  <DashboardAnalysisCounters />
  <Tabs v-model="analysisStore.viewMode" default-value="trend">
    <div class="mb-4 flex flex-wrap items-center gap-2">
      <TabsList>
        <TabsTrigger
          value="trend"
        >
          {{ $t('dashboard.trend') }}
        </TabsTrigger>
        <TabsTrigger
          value="heatmap"
        >
          {{ $t('dashboard.weekly_trend') }}
        </TabsTrigger>
      </TabsList>

      <Select v-if="analysisStore.viewMode === 'heatmap'" v-model="analysisStore.heatmapMetric">
        <SelectTrigger
          class="w-[120px]"
          :aria-label="`${$t('dashboard.weekly_trend')}: ${$t('dashboard.visits')} / ${$t('dashboard.visitors')}`"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="visits">
            {{ $t('dashboard.visits') }}
          </SelectItem>
          <SelectItem value="visitors">
            {{ $t('dashboard.visitors') }}
          </SelectItem>
        </SelectContent>
      </Select>
    </div>
    <TabsContent value="trend">
      <DashboardAnalysisViews v-if="analysisStore.viewMode === 'trend'" />
    </TabsContent>
    <TabsContent value="heatmap">
      <DashboardAnalysisHeatmap v-if="analysisStore.viewMode === 'heatmap'" :metric="analysisStore.heatmapMetric" />
    </TabsContent>
  </Tabs>
  <DashboardAnalysisMetrics />
</template>
