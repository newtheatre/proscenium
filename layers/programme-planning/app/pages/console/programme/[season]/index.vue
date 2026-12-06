<!-- A season's plan (screen 2): before a plan is started, "Start a plan"; after, the entries by
     state, placed against wanted, and the tray: what still wants placing, accepted first (W9). -->
<script setup lang="ts">
import { stageTone, type CallStatus } from '../../../../../shared/plans'

definePageMeta({ layout: 'console' })

type EntryState = 'candidate' | 'accepted' | 'declined' | 'withdrawn'
interface Plan { id: string, state: 'planning' | 'published' | 'closed', boardFrom: string, boardTo: string, publishedAt: number | null, version: number }
interface Overview { counts: Record<EntryState, number>, placed: number, wanted: number, proposals: number, toDecide: number }
interface Page {
  season: { id: string, slug: string, name: string, startsOn: string, endsOn: string }
  plan: Plan | null
  overview: Overview | null
  call: CallStatus | null
  may: { manage: boolean, publish: boolean, viewEntries: boolean, manageEntries: boolean }
}
interface Entry { id: string, title: string, kind: string, shape: 'timed' | 'drop-in', state: EntryState, minutes: number | null, performancesWanted: number, placed: number, inTray: boolean, stageName: string | null, stageKind: string | null }

const { t } = useT()
const { span, day } = useDates()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const route = useRoute()
const key = computed(() => String(route.params.season))
const { data, status, error, refresh } = await useAPI<Page>(() => `/api/programme-planning/seasons/${encodeURIComponent(key.value)}`, { key: `programme-planning:season:${key.value}` })
const plan = computed(() => data.value?.plan ?? null)
const { data: listed, refresh: refreshEntries } = await useAPI<{ entries: Entry[] }>(() => `/api/programme-planning/plans/${plan.value?.id}/entries`, {
  key: `programme-planning:entries:${key.value}`,
  immediate: !!plan.value && !!data.value?.may.viewEntries,
  watch: false,
})
const tray = computed(() => (listed.value?.entries ?? []).filter(e => e.inTray))
const adding = ref(false)
const bringing = ref(false)
const telling = ref(false)
const starting = ref(false)
const TONES = { planning: 'info', published: 'success', closed: 'neutral' } as const

const facts = computed(() => {
  const o = data.value?.overview
  if (!o) return []
  return [
    { label: t('programme-planning.plan.facts.dates'), value: span(plan.value!.boardFrom, plan.value!.boardTo) },
    { label: t('programme-planning.plan.facts.accepted'), value: String(o.counts.accepted) },
    { label: t('programme-planning.plan.facts.candidates'), value: String(o.counts.candidate) },
    { label: t('programme-planning.plan.facts.placed'), value: t('programme-planning.plans.placed', { placed: o.placed, wanted: o.wanted }) },
    ...(callFact.value ? [callFact.value] : []),
  ]
})
// Where the call is, leading to Call and slots, and the one next step it asks for (PP-37).
const callFact = computed(() => {
  const c = data.value?.call
  const o = data.value?.overview
  if (!c || !o) return null
  const count = o.proposals
  const value = c.phase === 'not-yet' && c.opensAt
    ? t('programme-planning.plan.call.opens', { date: day(c.opensAt) })
    : c.phase === 'open' && c.closesAt
      ? t('programme-planning.plan.call.open-until', { date: day(c.closesAt), count })
      : t(`programme-planning.plan.call.${c.phase}`, { count })
  return { label: t('programme-planning.plan.facts.call'), value, to: data.value?.may.manage ? `/console/programme/${data.value.season.slug}/call` : undefined }
})
const nextStep = computed(() => {
  const n = data.value?.overview?.toDecide ?? 0
  if (!n || !data.value?.call) return null
  return t(data.value.call.phase === 'open' && data.value.call.closesAt ? 'programme-planning.plan.call.decide-before' : 'programme-planning.plan.call.decide', { count: n })
})
// The board is where a season is worked out, so it leads; the entries and the call sit beside it, and
// adding by hand, bringing a production, telling acts and closing go in the ellipsis menu.
const actions = computed(() => {
  if (!plan.value) return []
  const slug = data.value!.season.slug
  const board = { label: t('programme-planning.board.open'), icon: 'i-lucide-layout-dashboard', to: `/console/programme/${slug}/board` }
  const entries = data.value?.may.viewEntries ? [{ label: t('programme-planning.entries.open'), icon: 'i-lucide-list', to: `/console/programme/${slug}/entries`, lesser: true }] : []
  const call = data.value?.may.manage ? [{ label: t('programme-planning.call-page.open'), icon: 'i-lucide-megaphone', to: `/console/programme/${slug}/call`, lesser: true }] : []
  return [board, ...entries, ...call]
})

const menu = computed(() => {
  if (!plan.value) return []
  const open = plan.value.state !== 'closed'
  const add = data.value?.may.manageEntries && open
    ? [
        { label: t('programme-planning.entry.add'), icon: 'i-lucide-plus', onSelect: () => { adding.value = true } },
        { label: t('programme-planning.entry.bring'), icon: 'i-lucide-drama', onSelect: () => { bringing.value = true } },
      ]
    : []
  // Screen 10, N5: telling acts by hand, once the plan is published.
  const tell = plan.value.state === 'published' && data.value?.may.publish ? [{ label: t('programme-planning.tell.open'), icon: 'i-lucide-send', onSelect: () => { telling.value = true } }] : []
  const closing = !data.value?.may.manage
    ? []
    : open
      ? [{ label: t('programme-planning.plan.close'), icon: 'i-lucide-lock', onSelect: () => { void setClosed(true) } }]
      : [{ label: t('programme-planning.plan.reopen'), icon: 'i-lucide-lock-open', onSelect: () => { void setClosed(false) } }]
  return [[...add, ...tell], closing]
})

async function setClosed(closed: boolean, undoing = false) {
  try {
    await $api(`/api/programme-planning/plans/${plan.value!.id}/${closed ? 'close' : 'reopen'}` as string, { method: 'POST', body: {} })
    await refresh()
    toast.add(closed
      ? { title: t('programme-planning.plan.closed-toast'), description: t('programme-planning.plan.closed-toast-description'), color: 'neutral', actions: undoing ? [] : [{ label: t('core.undo.button'), icon: 'i-lucide-undo-2', color: 'neutral', variant: 'outline', onClick: () => { void setClosed(false, true) } }] }
      : { title: t('programme-planning.plan.reopened-toast'), color: 'neutral' })
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, color: 'error' })
  }
}

function describe(e: Entry): string {
  return [
    t(`programme-planning.entry.state.${e.state}`),
    e.shape === 'drop-in' ? t('programme-planning.entry.shape.drop-in') : e.minutes ? t('programme-planning.entry.length', { count: e.minutes }) : t('programme-planning.entry.no-length'),
    t('programme-planning.plans.placed', { placed: e.placed, wanted: e.performancesWanted }),
  ].join(' · ')
}

async function start() {
  starting.value = true
  try {
    await $api(`/api/programme-planning/seasons/${data.value!.season.id}/plan` as string, { method: 'POST', body: {} })
    await refresh()
    await refreshEntries()
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, color: 'error' })
  }
  finally {
    starting.value = false
  }
}
async function changed() {
  await Promise.all([refresh(), refreshEntries()])
}

useSeoMeta({ title: () => data.value?.season.name ?? t('programme-planning.navigation.plans.label') })
</script>

<template>
  <PageFrame
    :title="data?.season.name ?? t('programme-planning.navigation.plans.label')"
    :trail="[{ label: t('programme-planning.navigation.plans.label'), to: '/console/programme' }]"
  >
    <template
      v-if="plan"
      #status
    >
      <StatusBadge
        :tone="TONES[plan.state]"
        :label="t(`programme-planning.plan.state.${plan.state}`)"
      />
    </template>
    <template
      v-if="actions.length"
      #primary
    >
      <PageActions
        :actions="actions"
        :menu="menu"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template v-if="data">
        <EmptyState
          v-if="!plan"
          :title="t('programme-planning.plan.none.title')"
          :description="t('programme-planning.plan.none.description', { season: data.season.name })"
          icon="i-lucide-layout-dashboard"
          :action="data.may.manage ? { label: t('programme-planning.plan.start'), icon: 'i-lucide-plus', onClick: start } : undefined"
        />
        <div
          v-else
          class="space-y-6"
        >
          <FactStrip :facts="facts" />
          <p
            v-if="nextStep"
            class="text-sm"
          >
            <ULink
              :to="`/console/programme/${data.season.slug}/entries?view=candidates`"
              class="text-highlighted hover:underline"
            >
              {{ nextStep }}
            </ULink>
          </p>
          <PageSection
            v-if="data.may.viewEntries"
            :title="t('programme-planning.tray.title')"
            :description="t('programme-planning.tray.description')"
          >
            <EmptyState
              v-if="!tray.length"
              :title="t('programme-planning.tray.empty.title')"
              :description="t('programme-planning.tray.empty.description')"
              icon="i-lucide-inbox"
            />
            <RecordList
              v-else
              :label="t('programme-planning.tray.title')"
              flush
            >
              <RecordListItem
                v-for="e in tray"
                :key="e.id"
                :to="`/console/programme/entries/${e.id}`"
                :icon="e.state === 'accepted' ? 'i-lucide-circle-check' : 'i-lucide-circle-dashed'"
                :name="e.title"
                :description="describe(e)"
                :muted="e.state === 'candidate'"
              >
                <StatusBadge
                  v-if="e.state === 'candidate' && e.stageName"
                  :tone="stageTone(e.stageKind)"
                  :label="e.stageName"
                />
              </RecordListItem>
            </RecordList>
          </PageSection>
        </div>
      </template>
    </DataBoundary>
    <ProgrammePlanningEntryDialog
      v-if="plan"
      v-model:open="adding"
      :plan-id="plan.id"
      @added="changed"
    />
    <ProgrammePlanningBringDialog
      v-if="plan"
      v-model:open="bringing"
      :plan-id="plan.id"
      @added="changed"
    />
    <ProgrammePlanningTellDialog
      v-if="plan"
      v-model:open="telling"
      :plan-id="plan.id"
      @told="changed"
    />
  </PageFrame>
</template>
