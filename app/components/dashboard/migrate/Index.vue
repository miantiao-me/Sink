<script setup lang="ts">
const USER_MIGRATE_TABS = ['links-export', 'links-import', 'access-export'] as const
const ADMIN_MIGRATE_TABS = ['backup', 'd1'] as const
const MIGRATE_TABS = [...USER_MIGRATE_TABS, ...ADMIN_MIGRATE_TABS] as const
type MigrateTab = typeof MIGRATE_TABS[number]

const DEFAULT_TAB: MigrateTab = 'links-export'
const route = useRoute()
const router = useRouter()
const { isAdmin } = useAuthSession()
const tabsScroller = useTemplateRef<HTMLElement>('tabsScroller')

function parseTab(value: unknown): MigrateTab {
  const candidate = Array.isArray(value) ? value[0] : value
  const allowedTabs: readonly string[] = isAdmin.value ? MIGRATE_TABS : USER_MIGRATE_TABS
  return typeof candidate === 'string' && allowedTabs.includes(candidate)
    ? candidate as MigrateTab
    : DEFAULT_TAB
}

const activeTab = computed<MigrateTab>({
  get: () => parseTab(route.query.tab),
  set: (tab) => {
    const query = { ...route.query }
    if (tab === DEFAULT_TAB)
      delete query.tab
    else
      query.tab = tab

    void router.push({ path: route.path, query, hash: route.hash })
  },
})

function scrollActiveTabIntoView() {
  nextTick(() => {
    tabsScroller.value
      ?.querySelector<HTMLElement>('[data-slot="tabs-trigger"][data-active]')
      ?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
  })
}

watch(activeTab, scrollActiveTabIntoView)
onMounted(scrollActiveTabIntoView)

watch(
  () => route.query.tab,
  (value) => {
    const tab = parseTab(value)
    const isCanonical = tab === DEFAULT_TAB
      ? value === undefined
      : value === tab

    if (isCanonical)
      return

    const query = { ...route.query }
    if (tab === DEFAULT_TAB)
      delete query.tab
    else
      query.tab = tab
    void router.replace({ path: route.path, query, hash: route.hash })
  },
  { immediate: true },
)
</script>

<template>
  <Tabs v-model="activeTab" default-value="links-export" class="min-w-0">
    <div ref="tabsScroller" class="max-w-full overflow-x-auto p-1">
      <TabsList
        class="min-w-max"
      >
        <TabsTrigger
          value="links-export"
        >
          {{ $t('migrate.export.title') }}
        </TabsTrigger>
        <TabsTrigger
          value="links-import"
        >
          {{ $t('migrate.import.title') }}
        </TabsTrigger>
        <TabsTrigger
          value="access-export"
        >
          {{ $t('migrate.access_export.title') }}
        </TabsTrigger>
        <TabsTrigger
          v-if="isAdmin"
          value="backup"
        >
          {{ $t('migrate.backup.title') }}
        </TabsTrigger>
        <TabsTrigger
          v-if="isAdmin"
          value="d1"
        >
          {{ $t('migrate.d1.title') }}
        </TabsTrigger>
      </TabsList>
    </div>

    <TabsContent
      value="links-export"
      force-mount
      :hidden="activeTab !== 'links-export'"
    >
      <DashboardMigrateExport />
    </TabsContent>
    <TabsContent
      value="links-import"
      force-mount
      :hidden="activeTab !== 'links-import'"
    >
      <DashboardMigrateImportForm />
    </TabsContent>
    <TabsContent
      value="access-export"
      force-mount
      :hidden="activeTab !== 'access-export'"
    >
      <DashboardMigrateAccessExport />
    </TabsContent>
    <TabsContent
      v-if="isAdmin"
      value="backup"
      force-mount
      :hidden="activeTab !== 'backup'"
    >
      <DashboardMigrateBackup />
    </TabsContent>
    <TabsContent
      v-if="isAdmin"
      value="d1"
      force-mount
      :hidden="activeTab !== 'd1'"
    >
      <DashboardMigrateD1 />
    </TabsContent>
  </Tabs>
</template>
