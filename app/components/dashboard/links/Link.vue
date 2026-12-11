<script setup lang="ts">
import type { DashboardLink } from '@/types/dashboard-links'
import { CalendarPlus2, Flame, Hourglass, MousePointerClick, ShieldAlert, Users } from '@lucide/vue'
import { parseURL } from 'ufo'

const props = defineProps<{
  link: DashboardLink
}>()

const { t, locale } = useI18n()
const { isAdmin, accessEnabled } = useAuthSession()
const showOwnerControls = computed(() => isAdmin.value && accessEnabled.value)
const ownerLabel = computed(() => {
  if (!showOwnerControls.value || !props.link.ownerEmail)
    return undefined
  return props.link.ownerEmail
})

const countersMap = inject(LINKS_COUNTERS_MAP_KEY)
const counters = computed(() => countersMap?.value?.[props.link.id])
const counterErrorIds = inject(LINKS_COUNTER_ERROR_IDS_KEY)
const retryCounters = inject(RETRY_LINK_COUNTERS_KEY)
const countersError = computed(() => counterErrorIds?.value.has(props.link.id) ?? false)
const statItems = computed(() => {
  const value = counters.value
  if (!value)
    return []
  return [
    { key: 'visits', icon: MousePointerClick, value: value.visits, label: t('links.stats.visits', { count: value.visits }), name: t('dashboard.visits') },
    { key: 'visitors', icon: Users, value: value.visitors, label: t('links.stats.visitors', { count: value.visitors }), name: t('dashboard.visitors') },
    { key: 'referers', icon: Flame, value: value.referers, label: t('links.stats.referers', { count: value.referers }), name: t('dashboard.referers') },
  ]
})

const requestUrl = useRequestURL()
const host = requestUrl.host
const displayHost = computed(() => props.link.domain || host)

function getLinkHost(url: string): string | undefined {
  const { host } = parseURL(url)
  return host
}

const shortLink = computed(() => `${requestUrl.protocol}//${displayHost.value}/${props.link.slug}`)
const linkIcon = computed(() => {
  if (props.link.favicon)
    return props.link.favicon
  const targetHost = getLinkHost(props.link.url)
  return targetHost ? `https://favicon.domain.pizza/${targetHost}?large=true` : '/icon.png'
})
const isExpired = computed(() => Boolean(props.link.expiration && props.link.expiration <= Math.floor(Date.now() / 1000)))
const noteText = computed(() => props.link.comment?.trim() ?? '')
const noteTitle = computed(() => noteText.value.split('\n')[0]?.trim() ?? '')
const noteTooltipOpen = shallowRef(false)
const summaryText = computed(() => props.link.title?.trim() || props.link.description?.trim() || '')
const tags = computed(() => props.link.tags ?? [])
const visibleTags = computed(() => tags.value.slice(0, 2))
const hiddenTagCount = computed(() => Math.max(0, tags.value.length - visibleTags.value.length))

function handleTitleFocus(event: FocusEvent) {
  if (noteText.value && (event.target as HTMLElement | null)?.matches?.(':focus-visible'))
    noteTooltipOpen.value = true
}
</script>

<template>
  <Card size="sm" class="relative isolate h-full min-w-0">
    <CardContent
      class="flex h-full min-w-0 flex-1 flex-col gap-3"
    >
      <div
        class="flex min-w-0 items-start gap-2"
      >
        <div
          class="group flex min-w-0 flex-1 cursor-pointer items-center gap-3"
        >
          <Avatar>
            <AvatarImage
              :src="linkIcon"
              :alt="link.slug"
              loading="lazy"
            />
            <AvatarFallback>
              <img
                src="/icon.png"
                :alt="link.slug"
                loading="lazy"
              >
            </AvatarFallback>
          </Avatar>

          <div class="min-w-0 flex-1 overflow-hidden">
            <div class="flex min-w-0 items-center">
              <NuxtLink
                class="
                  min-w-0 truncate rounded-md leading-5 font-bold outline-none
                  group-hover:underline group-hover:underline-offset-4
                  after:absolute after:inset-0 after:z-10 after:rounded-2xl
                  focus-visible:after:ring-3 focus-visible:after:ring-ring/50
                "
                :to="getDashboardLinkDetailLocation(link.slug)"
                @focus="handleTitleFocus"
                @blur="noteTooltipOpen = false"
              >
                <!-- Keep the tooltip trigger above the card-wide link overlay so hovering the card body does not open the comment tooltip. -->
                <Tooltip v-if="noteText" v-model:open="noteTooltipOpen">
                  <TooltipTrigger as-child>
                    <span class="relative z-20 block truncate">{{ noteTitle }}</span>
                  </TooltipTrigger>
                  <TooltipContent class="max-w-[90svw]">
                    <p class="wrap-break-word whitespace-pre-line">
                      {{ noteText }}
                    </p>
                  </TooltipContent>
                </Tooltip>
                <template v-else>
                  <span dir="ltr" class="sm:hidden">{{ link.domain ? `${link.domain}/${link.slug}` : link.slug }}</span>
                  <span
                    dir="ltr"
                    class="
                      hidden
                      sm:inline
                    "
                  >{{ displayHost }}/{{ link.slug }}</span>
                </template>
              </NuxtLink>
              <span
                v-if="link.unsafe"
                role="img"
                :aria-label="$t('links.unsafe')"
                :title="$t('links.unsafe')"
                class="ms-1 inline-flex shrink-0 text-destructive"
              >
                <ShieldAlert aria-hidden="true" class="size-4" />
              </span>
              <Badge
                v-if="isExpired"
                variant="destructive"
                class="ms-1 shrink-0"
              >
                {{ $t('links.expired') }}
              </Badge>
              <Badge
                v-if="ownerLabel"
                variant="outline"
                class="ms-1 max-w-32 min-w-0 shrink-0 truncate"
                :title="ownerLabel"
              >
                {{ ownerLabel }}
              </Badge>
            </div>

            <p v-if="noteTitle" class="truncate text-sm text-muted-foreground">
              <span dir="ltr" class="sm:hidden">{{ link.domain ? `${link.domain}/${link.slug}` : link.slug }}</span>
              <span
                dir="ltr"
                class="
                  hidden
                  sm:inline
                "
              >{{ displayHost }}/{{ link.slug }}</span>
            </p>
            <p v-if="summaryText" class="truncate text-sm">
              {{ summaryText }}
            </p>
          </div>
        </div>

        <DashboardLinksLinkActions
          :link="link"
          :short-link="shortLink"
          :icon="linkIcon"
          :show-owner-controls="showOwnerControls"
        />
      </div>
      <p dir="ltr" class="truncate text-sm" :title="link.url">
        {{ link.url }}
      </p>
      <div class="mt-auto flex flex-col space-y-3">
        <div
          v-if="tags.length"
          class="flex h-5 w-full min-w-0 items-center gap-1"
        >
          <Badge
            v-for="tag in visibleTags"
            :key="tag"
            variant="outline"
            class="max-w-24 min-w-0 shrink truncate"
          >
            {{ tag }}
          </Badge>
          <Badge
            v-if="hiddenTagCount"
            variant="outline"
            class="shrink-0 text-muted-foreground"
          >
            +{{ hiddenTagCount }}
          </Badge>
        </div>
        <div class="flex h-5 w-full min-w-0 items-center gap-2 text-sm">
          <div
            v-if="countersMap"
            class="flex shrink-0 items-center gap-1 tabular-nums"
          >
            <template v-if="countersError">
              <Button
                type="button"
                variant="link"
                class="h-5 px-0 text-xs text-destructive"
                :aria-label="$t('links.stats.retry', { slug: link.slug })"
                @click="retryCounters?.(link.id)"
              >
                {{ $t('common.try_again') }}
              </Button>
            </template>
            <template v-else-if="counters">
              <Tooltip v-for="item in statItems" :key="item.key">
                <TooltipTrigger as-child>
                  <button
                    type="button"
                    class="
                      relative z-20 inline-flex rounded-full outline-none
                      focus-visible:ring-2 focus-visible:ring-ring/50
                    "
                    :aria-label="item.label"
                  >
                    <Badge variant="secondary" class="shrink-0">
                      <component
                        :is="item.icon" aria-hidden="true" class="size-3.5"
                      />
                      {{ item.value }}
                    </Badge>
                  </button>
                </TooltipTrigger>
                <TooltipContent>{{ item.name }}</TooltipContent>
              </Tooltip>
            </template>
            <Skeleton v-else class="h-5 w-28 rounded-full bg-secondary" />
          </div>
          <div class="ms-auto flex shrink-0 items-center space-x-2">
            <Tooltip>
              <TooltipTrigger as-child>
                <button
                  type="button"
                  class="
                    relative z-20 inline-flex items-center rounded-sm leading-5
                    whitespace-nowrap outline-none
                    focus-visible:ring-2 focus-visible:ring-ring/50
                  "
                  :aria-label="$t('links.created_at')"
                >
                  <CalendarPlus2 aria-hidden="true" class="me-1 size-4" /> {{ shortDate(link.createdAt, locale) }}
                </button>
              </TooltipTrigger>
              <TooltipContent>
                <div class="flex flex-col">
                  <p>{{ $t('links.created_at') }}: {{ longDate(link.createdAt, locale) }}</p>
                  <p>{{ $t('links.updated_at') }}: {{ longDate(link.updatedAt, locale) }}</p>
                </div>
              </TooltipContent>
            </Tooltip>
            <template v-if="link.expiration">
              <Separator orientation="vertical" />
              <Tooltip>
                <TooltipTrigger as-child>
                  <button
                    type="button"
                    class="
                      relative z-20 inline-flex items-center rounded-sm
                      leading-5 whitespace-nowrap outline-none
                      focus-visible:ring-2 focus-visible:ring-ring/50
                    "
                    :aria-label="$t('links.expires_at')"
                  >
                    <Hourglass aria-hidden="true" class="me-1 size-4" /> {{ shortDate(link.expiration, locale) }}
                  </button>
                </TooltipTrigger>
                <TooltipContent>
                  {{ $t('links.expires_at') }}: {{ longDate(link.expiration, locale) }}
                </TooltipContent>
              </Tooltip>
            </template>
          </div>
        </div>
      </div>
    </CardContent>
  </Card>
</template>
