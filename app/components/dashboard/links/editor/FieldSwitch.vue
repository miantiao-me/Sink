<script setup lang="ts">
import type { BadgeVariants } from '@/components/ui/badge'

const props = defineProps<{
  id: string
  modelValue?: boolean
  label: string
  description?: string
  badge?: string
  badgeVariant?: BadgeVariants['variant']
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const describedBy = computed(() => {
  const ids: string[] = []
  if (props.badge)
    ids.push(`${props.id}-status`)
  if (props.description)
    ids.push(`${props.id}-description`)
  return ids.length ? ids.join(' ') : undefined
})
</script>

<template>
  <Field orientation="horizontal">
    <FieldContent>
      <div class="flex flex-wrap items-center gap-2">
        <FieldLabel :for="id">
          {{ label }}
        </FieldLabel>
        <Badge
          v-if="badge"
          :id="`${id}-status`"
          :variant="badgeVariant ?? 'secondary'"
        >
          {{ badge }}
        </Badge>
      </div>
      <FieldDescription v-if="description" :id="`${id}-description`">
        {{ description }}
      </FieldDescription>
    </FieldContent>
    <Switch
      :id="id"
      :model-value="modelValue"
      :aria-describedby="describedBy"
      @update:model-value="emit('update:modelValue', $event)"
    />
  </Field>
</template>
