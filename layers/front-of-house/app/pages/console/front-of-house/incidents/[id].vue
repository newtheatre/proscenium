<!-- One incident (Front of house specification, part 5, "Incident"): what happened, the people
     involved (welfare details behind Show), follow-up actions and the log. The primary action is
     Close, which says up front when an action is still open; the severity and category are changed
     where they are shown, and a reviewer can add a person or an action, and reopen a closed
     incident. Opening the page is audited. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { IncidentDialog } from '../../../../components/FrontOfHouseIncidentDialog.vue'
import type { IncidentPerson } from '../../../../components/FrontOfHouseIncidentPeople.vue'

type Severity = 'minor' | 'moderate' | 'serious'
type State = 'reported' | 'in_review' | 'closed'
interface Action {
  id: string
  what: string
  ownerId: string | null
  dueOn: string | null
  state: 'open' | 'done' | 'dropped'
  resolvedAt: number | null
  resolvedNote: string | null
}
interface Update {
  id: string
  kind: 'comment' | 'state' | 'severity' | 'category'
  from: string | null
  to: string | null
  body: string | null
  authorId: string
  at: number
}
interface Incident {
  id: string
  reference: string
  kind: 'incident' | 'near_miss'
  categoryId: string | null
  severity: Severity
  state: State
  whereNote: string | null
  occurredAt: number
  whatHappened: string
  immediateAction: string | null
  firstAidGiven: boolean
  emergencyServicesCalled: boolean
  reportedBy: { id: string, name: string }
  reportedAt: number
  closedAt: number | null
  closingNote: string | null
  people: IncidentPerson[]
  actions: Action[]
  updates: Update[]
  names: Record<string, string>
  categories: { id: string, label: string }[]
}

const { t } = useT()
const write = useAct()
const { toRefusal } = useRefusal()
const toast = useToast()
const { dateTime, day } = useDates()
const route = useRoute()
const id = computed(() => String(route.params.id))
const { data, status, error, refresh } = await useAPI<Incident>(() => `/api/front-of-house/incidents/${encodeURIComponent(id.value)}`, { key: `front-of-house:incident:${id.value}` })

const STATE = { reported: 'warning', in_review: 'info', closed: 'neutral' } as const
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const at = (path: string) => `/api/front-of-house/incidents/${encodeURIComponent(id.value)}${path}`

async function act(path: string, body: Record<string, unknown>, done: string): Promise<boolean> {
  refusal.value = null
  try {
    await write(at(path), { method: path.endsWith('/index') ? 'PUT' : 'POST', body })
    toast.add({ title: done, color: 'success' })
    await refresh()
    return true
  }
  catch (e) {
    refusal.value = toRefusal(e)
    return false
  }
}

// The dialogues: one open at a time.
const dialog = ref<IncidentDialog | null>(null)
function open(which: IncidentDialog) {
  refusal.value = null
  dialog.value = which
}
async function resolve(action: Action, state: 'done' | 'dropped') {
  await act(`/actions/${encodeURIComponent(action.id)}/resolve`, { state }, t(`front-of-house.incident.action-${state}`))
}
async function startReview() {
  await act('/open', {}, t('front-of-house.incident.opened'))
}

const severities = computed(() => (['minor', 'moderate', 'serious'] as const).map(value => ({ value, label: t(`front-of-house.severities.${value}`) })))
const categoryItems = computed(() => [{ value: '', label: t('front-of-house.incident.no-category') }, ...(data.value?.categories ?? []).map(c => ({ value: c.id, label: c.label }))])
const categoryLabel = (catId: string | null) => catId ? data.value?.categories.find(c => c.id === catId)?.label ?? '' : t('front-of-house.incident.no-category')
const nameOf = (accountId: string | null) => accountId ? data.value?.names[accountId] ?? '' : ''

const primary = computed(() => {
  const d = data.value
  if (!d) return null
  if (d.state === 'reported') return { label: t('front-of-house.incident.start-review'), icon: 'i-lucide-folder-open', run: startReview }
  if (d.state === 'in_review') return { label: t('front-of-house.incident.close'), icon: 'i-lucide-circle-check', run: async () => open('close') }
  return { label: t('front-of-house.incident.reopen'), icon: 'i-lucide-rotate-ccw', run: async () => open('reopen') }
})
const actions = computed<DropdownMenuItem[][]>(() => {
  const d = data.value
  if (!d || d.state === 'closed') return []
  return [[
    { label: t('front-of-house.incident.add-comment'), icon: 'i-lucide-message-square-plus', onSelect: () => open('review') },
    { label: t('front-of-house.incident.add-person'), icon: 'i-lucide-user-plus', onSelect: () => open('person') },
    { label: t('front-of-house.incident.add-action'), icon: 'i-lucide-list-plus', onSelect: () => open('action') },
  ]]
})
const summary = computed(() => {
  const d = data.value
  if (!d) return []
  return [
    { label: t('front-of-house.incidents.column.kind'), value: t(`front-of-house.incident-kinds.${d.kind}`) },
    { label: t('front-of-house.incidents.column.occurred'), value: dateTime(d.occurredAt) },
    // While it is open the severity and category are the two fields below, so they are not said twice.
    ...(d.state === 'closed'
      ? [{ label: t('front-of-house.incident.category'), value: categoryLabel(d.categoryId) }, { label: t('front-of-house.incidents.column.severity'), value: t(`front-of-house.severities.${d.severity}`) }]
      : []),
    { label: t('front-of-house.incident.reported-by'), value: d.reportedBy.name },
    ...(d.whereNote ? [{ label: t('front-of-house.incident.where'), value: d.whereNote }] : []),
  ]
})
const logLine = (u: Update) => {
  if (u.kind === 'comment') return u.body ?? t('front-of-house.incident.log.removed')
  if (u.kind === 'state') return t('front-of-house.incident.log.state', { to: u.to ? t(`front-of-house.incident-states.${u.to}`) : '' }) + (u.body ? `: ${u.body}` : '')
  if (u.kind === 'severity') return t('front-of-house.incident.log.severity', { to: u.to ? t(`front-of-house.severities.${u.to}`) : '' })
  return t('front-of-house.incident.log.category', { to: categoryLabel(u.to) })
}
const timeline = computed(() => (data.value?.updates ?? []).map(u => ({ value: u.id, title: logLine(u), description: `${nameOf(u.authorId)} · ${dateTime(u.at)}`, icon: u.kind === 'comment' ? 'i-lucide-message-square' : 'i-lucide-history' })))
const trail = computed(() => [{ label: t('front-of-house.navigation.incidents.label'), to: '/console/front-of-house/incidents' }])
// Changed in place (IN-3): each saves on its own, and the log records it.
async function setSeverity(severity: Severity) {
  if (severity !== data.value?.severity) await act('/review', { severity }, t('front-of-house.incident.reviewed'))
}
async function setCategory(categoryId: string) {
  if ((categoryId || null) !== data.value?.categoryId) await act('/review', { categoryId: categoryId || null }, t('front-of-house.incident.reviewed'))
}
const openActions = computed(() => (data.value?.actions ?? []).filter(a => a.state === 'open').length)
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: d }">
      <PageRecord
        :title="d.reference"
        :status="{ label: t(`front-of-house.incident-states.${d.state}`), tone: STATE[d.state as State] }"
        :actions="actions"
        :summary="summary"
        record-type="front-of-house.incident"
        :record-id="d.id"
        :tabs="[{ id: 'incident', label: t('front-of-house.incident.tab') }]"
        :trail="trail"
        :primary="primary ?? undefined"
        @primary="primary?.run()"
      >
        <template #tab-incident>
          <div class="space-y-6">
            <RefusalNotice :refusal="refusal" />
            <div
              v-if="d.state !== 'closed'"
              class="grid gap-4 sm:grid-cols-2"
            >
              <UFormField :label="t('front-of-house.incidents.column.severity')">
                <USelect
                  :model-value="d.severity"
                  :items="severities"
                  value-key="value"
                  @update:model-value="v => setSeverity(v as Severity)"
                />
              </UFormField>
              <UFormField :label="t('front-of-house.incident.category')">
                <USelectMenu
                  :model-value="d.categoryId ?? ''"
                  :items="categoryItems"
                  value-key="value"
                  @update:model-value="v => setCategory(String(v ?? ''))"
                />
              </UFormField>
            </div>
            <PageSection :title="t('front-of-house.incident.what-happened')">
              <div class="space-y-3">
                <p class="whitespace-pre-line">
                  {{ d.whatHappened }}
                </p>
                <p
                  v-if="d.immediateAction"
                  class="whitespace-pre-line"
                >
                  <span class="font-medium">{{ t('front-of-house.incident.immediate-action') }}</span>
                  {{ d.immediateAction }}
                </p>
                <div class="flex flex-wrap gap-2">
                  <StatusBadge
                    v-if="d.firstAidGiven"
                    tone="warning"
                    :label="t('front-of-house.incident.first-aid')"
                  />
                  <StatusBadge
                    v-if="d.emergencyServicesCalled"
                    tone="danger"
                    :label="t('front-of-house.incident.emergency-services')"
                  />
                </div>
                <p
                  v-if="d.closingNote"
                  class="whitespace-pre-line text-muted"
                >
                  {{ t('front-of-house.incident.closing-note', { note: d.closingNote }) }}
                </p>
              </div>
            </PageSection>

            <FrontOfHouseIncidentPeople
              :people="d.people"
              :open="d.state !== 'closed'"
              @add="open('person')"
            />

            <PageSection :title="t('front-of-house.incident.actions')">
              <template
                v-if="d.state !== 'closed'"
                #actions
              >
                <UButton
                  icon="i-lucide-list-plus"
                  color="neutral"
                  variant="outline"
                  :label="t('front-of-house.incident.add-action')"
                  @click="open('action')"
                />
              </template>
              <p
                v-if="!d.actions.length"
                class="text-muted"
              >
                {{ t('front-of-house.incident.no-actions') }}
              </p>
              <RecordList
                v-else
                :label="t('front-of-house.incident.actions')"
                flush
              >
                <RecordListItem
                  v-for="a in d.actions"
                  :key="a.id"
                  icon="i-lucide-list-todo"
                  :name="a.what"
                  :description="[a.ownerId ? nameOf(a.ownerId) : null, a.dueOn ? t('front-of-house.incident.due', { when: day(a.dueOn) }) : null].filter(Boolean).join(' · ')"
                  :muted="a.state !== 'open'"
                >
                  <div
                    v-if="a.state === 'open'"
                    class="flex gap-2"
                  >
                    <UButton
                      color="neutral"
                      variant="outline"
                      :label="t('front-of-house.incident.mark-done')"
                      loading-auto
                      @click="resolve(a, 'done')"
                    />
                    <UButton
                      color="neutral"
                      variant="outline"
                      :label="t('front-of-house.incident.drop')"
                      loading-auto
                      @click="resolve(a, 'dropped')"
                    />
                  </div>
                  <StatusBadge
                    v-else
                    tone="neutral"
                    :label="t(`front-of-house.incident.action-state.${a.state}`)"
                  />
                </RecordListItem>
              </RecordList>
            </PageSection>

            <PageSection
              v-if="timeline.length"
              :title="t('front-of-house.incident.log')"
            >
              <UTimeline :items="timeline" />
            </PageSection>
          </div>
        </template>
      </PageRecord>

      <FrontOfHouseIncidentDialog
        v-model:dialog="dialog"
        :incident-id="d.id"
        :open-actions="openActions"
        @done="refresh()"
      />
    </template>
  </DataBoundary>
</template>
