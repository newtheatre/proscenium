<!-- A production's workspace (S14, PD-05): Overview, Team, Tasks, Schedule, Rights and Show reports by ability, then every tab another
     module adds through productions.workspace-tab. The tab is in the address so a link opens the right one. -->
<script setup lang="ts">
import type { Workspace } from '../../../../shared/productions'

const { t } = useT()
const route = useRoute()
const router = useRouter()
const slug = computed(() => String(route.params.slug))
const { data, status, error, refresh } = await useAPI<Workspace>(() => `/api/productions/workspace/${encodeURIComponent(slug.value)}`, { key: `productions:workspace:${slug.value}` })

watch(data, (d) => {
  if (d && d.production.moved) void router.replace({ path: `/members/productions/${encodeURIComponent(d.production.slug)}`, query: route.query })
}, { immediate: true })

// A component no one answers to is left out rather than breaking the page.
const contributed = computed(() => (data.value?.tabs ?? []).flatMap((c) => {
  const component = resolveComponent(c.component)
  return typeof component === 'string' ? [] : [{ ...c, component }]
}))
const tabs = computed(() => [
  { value: 'overview', label: t('productions.workspace.overview'), icon: 'i-lucide-layout-dashboard' },
  { value: 'team', label: t('productions.workspace.team'), icon: 'i-lucide-users' },
  ...(data.value?.canSchedule ? [{ value: 'tasks', label: t('productions.workspace.tasks'), icon: 'i-lucide-list-checks' }] : []),
  ...(data.value?.canSchedule ? [{ value: 'schedule', label: t('productions.workspace.schedule'), icon: 'i-lucide-calendar-days' }] : []),
  ...(data.value?.canRights ? [{ value: 'rights', label: t('productions.workspace.rights'), icon: 'i-lucide-scroll-text' }] : []),
  ...(data.value?.canReports ? [{ value: 'show-reports', label: t('productions.workspace.show-reports'), icon: 'i-lucide-clipboard-list' }] : []),
  ...contributed.value.map(c => ({ value: c.id, label: t(c.labelKey) })),
])
const view = computed({
  get: () => tabs.value.some(x => x.value === route.query.tab) ? String(route.query.tab) : 'overview',
  set: v => router.replace({ query: { ...route.query, tab: v } }),
})
const open = computed(() => contributed.value.find(c => c.id === view.value))
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: d }">
      <PageFrame
        :title="d.production.title"
        :trail="[{ label: t('productions.navigation.mine.label'), to: '/members/productions' }]"
      >
        <TabStrip>
          <UTabs
            v-model="view"
            :items="tabs"
            :content="false"
            variant="link"
            :ui="{ list: 'overflow-x-auto overflow-y-hidden [scrollbar-width:none]', trigger: 'shrink-0', label: 'whitespace-nowrap overflow-visible' }"
          />
        </TabStrip>
        <div class="mt-6">
          <ProductionsWorkspaceOverview
            v-if="view === 'overview'"
            :workspace="d"
          />
          <ProductionsWorkspaceTeam
            v-else-if="view === 'team'"
            :team="d.team"
            :production-id="d.production.id"
            :under-eighteen="d.underEighteen"
            :manage="d.canManage"
          />
          <ProductionsTasks
            v-else-if="view === 'tasks'"
            :production-id="d.production.id"
          />
          <ProductionsSchedule
            v-else-if="view === 'schedule'"
            :production-id="d.production.id"
          />
          <ProductionsRights
            v-else-if="view === 'rights'"
            :production-id="d.production.id"
          />
          <ProductionsWorkspaceReports
            v-else-if="view === 'show-reports'"
            :production-id="d.production.id"
          />
          <component
            :is="open.component"
            v-else-if="open"
            :production-id="d.production.id"
          />
        </div>
      </PageFrame>
    </template>
  </DataBoundary>
</template>
