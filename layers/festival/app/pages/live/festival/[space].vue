<!-- Today's sheet for one space (L2): the venue-day sheet in Live mode, with what is on now marked
     and the next start counted down, read again every festival.control.refresh (AT-4). -->
<script setup lang="ts">
import { useDocumentVisibility, useIntervalFn } from '@vueuse/core'
import { isStale } from '../../../../shared/control'
import type { Sheet } from '../../../../shared/sheet'

interface LiveSheet { sheet: Sheet | null, running: boolean, readAt: number, refreshMs: number }

const MINUTE = 60_000 // not-policy: a minute in milliseconds
const { t } = useT()
const { time, dayNamed } = useDates()
const route = useRoute()
const path = computed(() => `/api/festival/live/${encodeURIComponent(String(route.params.space))}`)
const { data, status, error, refresh } = await useAPI<LiveSheet>(() => path.value, { key: `festival:live:${path.value}` })

const { pause, resume } = useIntervalFn(() => { void refresh() }, computed(() => data.value?.refreshMs ?? 30_000)) // not-policy: until the setting is read
const visible = useDocumentVisibility()
watch(visible, (state) => {
  if (state === 'visible') {
    void refresh()
    resume()
  }
  else pause()
})
const now = useClock(15_000) // not-policy: how often the countdown moves
const sheet = computed(() => data.value?.sheet ?? null)
const live = computed(() => (sheet.value?.running ?? []).filter(i => !i.cancelled))
const current = computed(() => {
  const at = now.value
  return data.value?.running && at !== null ? live.value.filter(i => i.startsAt <= at && at < i.endsAt).map(i => i.id) : []
})
const next = computed(() => {
  const at = now.value
  return at === null ? null : live.value.find(i => i.startsAt > at) ?? null
})
const minutesToNext = computed(() => next.value && now.value !== null ? Math.max(0, Math.ceil((next.value.startsAt - now.value) / MINUTE)) : 0)
const stale = computed(() => !!data.value && now.value !== null && isStale(data.value.readAt, now.value, data.value.refreshMs))
const notes = computed(() => sheet.value ? `/api/festival/sheet/${encodeURIComponent(sheet.value.festivalId)}/${encodeURIComponent(sheet.value.spaceId)}/${sheet.value.operatingDay}/notes` : '')
</script>

<template>
  <PageLive
    :title="sheet?.space ?? t('festival.live.title')"
    :context="sheet ? [dayNamed(sheet.operatingDay), sheet.festival].join(' · ') : undefined"
    back="/live/festival"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: d }">
        <EmptyState
          v-if="!d.sheet"
          icon="i-lucide-tent"
          :title="t('festival.control.none.title')"
          :description="t('festival.control.none.description')"
        />
        <div
          v-else
          class="flex flex-col gap-6 text-lg"
        >
          <div class="flex flex-wrap items-baseline justify-between gap-3">
            <p
              v-if="next && d.running"
              class="text-2xl font-semibold"
              role="timer"
            >
              {{ minutesToNext ? t('festival.live.next-in', { title: next.title, count: minutesToNext }) : t('festival.live.next-now', { title: next.title }) }}
            </p>
            <p
              class="text-sm"
              :class="stale ? 'font-semibold text-warning' : 'text-muted'"
              role="status"
            >
              {{ stale ? t('festival.control.stale', { time: time(d.readAt) }) : t('festival.control.read-at', { time: time(d.readAt) }) }}
            </p>
          </div>
          <PageSection :title="t('festival.sheet.running.title')">
            <FestivalRunningOrder
              :items="d.sheet.running"
              :current="current"
            />
          </PageSection>
          <PageSection
            v-for="s in d.sheet.sections"
            :key="s.id"
            :title="t(s.label)"
          >
            <FestivalSheetSection :section="s" />
          </PageSection>
          <PageSection :title="t('festival.sheet.notes.title')">
            <FestivalSheetNotes
              :notes="d.sheet.notes"
              :can-note="d.sheet.canNote"
              :post="notes"
              @added="refresh()"
            />
          </PageSection>
        </div>
      </template>
    </DataBoundary>
  </PageLive>
</template>
