<script setup lang="ts">
definePageMeta({
  layout: 'dashboard',
})
</script>

<template>
  <div class="space-y-6">
    <h1 class="sr-only">
      {{ $t('nav.check') }}
    </h1>
    <DashboardCheck />
  </div>
</template>
