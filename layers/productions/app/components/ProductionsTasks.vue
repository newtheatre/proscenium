<!-- A production's tasks and milestones (S2, S16; PD-14, PD-15): views as tabs, a search, Filters, a square box
     to tick, and a menu (also on right click) to mark not needed, reopen or edit. Leads add tasks and apply
     a production template; a task that closes itself says what closes it. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { TaskPage, TaskRow } from '../../shared/productions'
import { ownerKey, type TaskDue, type TaskView } from '../composables/useTaskList'

const props = defineProps<{ productionId: string }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { offer } = useUndo()
const toast = useToast()
const { day, dayNamed } = useDates()
const { data, status, error, refresh, view, search, filters, filtersOn, clearFilters, tasks, counts, toggle } = await useTaskList(() => props.productionId)
const departmentItems = computed(() => (data.value?.departments ?? []).map(d => ({ value: d.id, label: d.name })))
const ownerItems = computed(() => [...new Map((data.value?.tasks ?? []).flatMap((x) => {
  const key = ownerKey(x)
  return key ? [[key, x.ownerPositionName ?? x.ownerName ?? '']] as const : []
})).entries()].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label)))
const dueItems = computed(() => (['overdue', 'week', 'undated'] as TaskDue[]).map(v => ({ value: v, label: t(`productions.tasks.due.${v}`) })))

const tabs = computed(() => (['open', 'mine', 'milestones', 'done'] as TaskView[]).map(v => ({ value: v, label: t(`productions.tasks.views.${v}`), badge: counts.value[v] || undefined })))
const positions = computed(() => data.value?.positions ?? [])
const overdue = (x: TaskRow) => x.state === 'open' && !!x.dueOn && x.dueOn < (data.value?.today ?? '')
const describe = (x: TaskRow) => [
  x.dueOn ? t('productions.tasks.due-on', { date: day(x.dueOn) }) : t('productions.tasks.undated'),
  x.ownerPositionName ?? x.ownerName,
  x.state === 'not-needed' ? t('productions.tasks.not-needed-because', { reason: x.notNeededReason ?? '' }) : null,
].filter(Boolean).join(' · ')

const editing = ref<TaskRow | null>(null)
const dialog = ref(false)
const notNeeded = ref<TaskRow | null>(null)
const notNeededOpen = ref(false)
function edit(x: TaskRow | null) {
  editing.value = x
  dialog.value = true
}
async function saved(message: string) {
  await refresh()
  offer(message)
}
async function markedNotNeeded(x: TaskRow) {
  await refresh()
  offer(t('productions.tasks.not-needed-toast', { title: x.title }), async () => {
    await $api(`/api/productions/${encodeURIComponent(props.productionId)}/tasks/${x.id}/tick` as string, { method: 'POST', body: { to: 'open' } })
    await refresh()
  })
}
async function reopen(x: TaskRow) {
  await toggle(x)
}
async function apply(templateId: string, skipDuplicates = false) {
  try {
    const { made } = await $api<{ made: number }>(`/api/productions/${encodeURIComponent(props.productionId)}/tasks/apply` as string, { method: 'POST', headers: { 'idempotency-key': crypto.randomUUID() }, body: { templateId, skipDuplicates } })
    toast.add({ title: t('productions.tasks.applied', { count: made }), color: 'success' })
    await refresh()
  }
  catch (e) {
    const r = toRefusal(e)
    toast.add({ title: r.reason, description: r.remedy, color: 'error' })
  }
}
// PD-47: a template with titles already here from another one asks first; any other applies at once.
const applying = ref<TaskPage['templates'][number] | null>(null)
const applyOpen = ref(false)
function choose(x: TaskPage['templates'][number]) {
  if (!x.duplicates.length) return apply(x.id)
  applying.value = x
  applyOpen.value = true
}
const applyItems = computed<DropdownMenuItem[]>(() => (data.value?.templates ?? []).map(x => ({ label: x.name, onSelect: () => choose(x) })))
const actions = (x: TaskRow): DropdownMenuItem[][] => [
  [
    ...(x.canWork && x.state === 'open' ? [{ label: t('productions.tasks.not-needed'), icon: 'i-lucide-circle-slash', onSelect: () => { notNeeded.value = x; notNeededOpen.value = true } }] : []),
    ...(data.value?.canManage && x.state !== 'open' ? [{ label: t('productions.tasks.reopen'), icon: 'i-lucide-rotate-ccw', onSelect: () => reopen(x) }] : []),
  ],
  data.value?.canManage ? [{ label: t('productions.tasks.edit-short'), icon: 'i-lucide-pencil', onSelect: () => edit(x) }] : [],
].filter(g => g.length)
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: d }">
      <PageSection
        :title="t('productions.tasks.title')"
        :description="d.datedByPerformances ? undefined : t('productions.tasks.dated-later')"
      >
        <template
          v-if="d.canManage"
          #actions
        >
          <UDropdownMenu
            v-if="applyItems.length"
            :items="applyItems"
          >
            <UButton
              :label="t('productions.tasks.apply')"
              icon="i-lucide-list-plus"
              color="neutral"
              variant="outline"
            />
          </UDropdownMenu>
          <UButton
            :label="t('productions.tasks.new')"
            icon="i-lucide-plus"
            color="neutral"
            variant="outline"
            @click="edit(null)"
          />
        </template>
        <div class="flex flex-wrap items-center gap-3">
          <TabStrip class="min-w-0 flex-1">
            <UTabs
              v-model="view"
              :items="tabs"
              :content="false"
              variant="link"
              :ui="{ list: 'overflow-x-auto overflow-y-hidden [scrollbar-width:none]', trigger: 'shrink-0', label: 'whitespace-nowrap overflow-visible' }"
            />
          </TabStrip>
          <UInput
            v-model="search"
            icon="i-lucide-search"
            :placeholder="t('productions.tasks.search')"
            :aria-label="t('productions.tasks.search')"
            class="sm:w-64"
          />
          <FilterPanel
            :count="filtersOn"
            @clear="clearFilters"
          >
            <UFormField :label="t('productions.tasks.filter.department')">
              <USelectMenu
                v-model="filters.department"
                :items="departmentItems"
                value-key="value"
                :placeholder="t('productions.tasks.filter.any')"
              />
            </UFormField>
            <UFormField :label="t('productions.tasks.filter.owner')">
              <USelectMenu
                v-model="filters.owner"
                :items="ownerItems"
                value-key="value"
                :placeholder="t('productions.tasks.filter.any')"
              />
            </UFormField>
            <UFormField :label="t('productions.tasks.filter.due')">
              <USelect
                v-model="filters.due"
                :items="dueItems"
                :placeholder="t('productions.tasks.filter.any')"
              />
            </UFormField>
          </FilterPanel>
        </div>
        <EmptyState
          v-if="!tasks.length"
          icon="i-lucide-list-checks"
          :title="filtersOn || search.trim() ? t('productions.tasks.empty.filtered') : t(`productions.tasks.empty.${view}`)"
        />
        <RecordList
          v-else
          :label="t('productions.tasks.title')"
          flush
        >
          <RecordListItem
            v-for="x in tasks"
            :key="x.id"
            :description="describe(x)"
            :muted="x.state === 'not-needed'"
          >
            <template #leading>
              <UCheckbox
                :model-value="x.state === 'done'"
                :disabled="!x.canWork || x.state === 'not-needed'"
                :aria-label="t('productions.tasks.tick', { title: x.title })"
                @update:model-value="toggle(x)"
              />
            </template>
            <template #name>
              <span :class="x.state === 'not-needed' && 'line-through'">{{ x.title }}</span>
            </template>
            <UBadge
              v-if="x.kind === 'milestone'"
              :label="t('productions.tasks.kind-milestone')"
              color="neutral"
              variant="subtle"
            />
            <UBadge
              v-if="x.closesWhen && x.ruleAvailable"
              :label="t('productions.tasks.closes-itself', { rule: ruleLabel(x.closesWhen, positions, t) })"
              color="neutral"
              variant="outline"
            />
            <StatusBadge
              v-if="overdue(x)"
              tone="danger"
              :label="t('productions.tasks.overdue', { date: dayNamed(x.dueOn!) })"
            />
            <RowActions
              :items="actions(x)"
              :label="t('productions.tasks.actions', { title: x.title })"
            />
          </RecordListItem>
        </RecordList>
      </PageSection>
      <ProductionsTaskDialog
        v-model:open="dialog"
        :production-id="productionId"
        :task="editing"
        :page="d"
        @saved="saved"
      />
      <ProductionsApplyTemplateDialog
        v-model:open="applyOpen"
        :template="applying"
        @apply="skip => applying && apply(applying.id, skip)"
      />
      <ProductionsNotNeededDialog
        v-model:open="notNeededOpen"
        :production-id="productionId"
        :task="notNeeded"
        @saved="markedNotNeeded"
      />
    </template>
  </DataBoundary>
</template>
