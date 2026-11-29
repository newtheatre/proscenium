<!-- Festival control (L1, FE-22): a tile per shown column, two across on a phone and five on a
     laptop, read again every festival.control.refresh and on coming back to the tab (AT-4). -->
<script setup lang="ts">
import { useDocumentVisibility, useIntervalFn } from '@vueuse/core'
import { isStale, type ControlView } from '../../../../shared/control'

const { t } = useT()
const { time, dayNamed } = useDates()
const { data, status, error, refresh } = await useAPI<ControlView>('/api/festival/control/current', { key: 'festival:control' })

const refreshMs = computed(() => data.value?.refreshMs ?? 30_000) // not-policy: until the setting is read
const { pause, resume } = useIntervalFn(() => { void refresh() }, refreshMs)
const visible = useDocumentVisibility()
watch(visible, (now) => {
  if (now === 'visible') {
    void refresh()
    resume()
  }
  else pause()
})
const now = ref(Date.now())
useIntervalFn(() => { now.value = Date.now() }, 5_000) // not-policy: how often the age is checked
const stale = computed(() => !!data.value && isStale(data.value.readAt, now.value, data.value.refreshMs))
const context = computed(() => data.value?.festival ? [data.value.festival.name, data.value.day ? dayNamed(data.value.day) : null].filter(Boolean).join(' · ') : undefined)
</script>

<template>
  <PageLive
    :title="t('festival.control.title')"
    :context="context"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: d }">
        <div class="flex flex-col gap-4">
          <EmptyState
            v-if="!d.festival || !d.day"
            icon="i-lucide-tent"
            :title="t('festival.control.none.title')"
            :description="t('festival.control.none.description')"
          />
          <template v-else>
            <p
              class="text-sm"
              :class="stale ? 'font-semibold text-warning' : 'text-muted'"
              role="status"
            >
              {{ stale ? t('festival.control.stale', { time: time(d.readAt) }) : t('festival.control.read-at', { time: time(d.readAt) }) }}
              <template v-if="!d.running">
                · {{ t('festival.control.not-today', { day: dayNamed(d.day) }) }}
              </template>
            </p>
            <UAlert
              v-if="!d.counting"
              color="neutral"
              variant="subtle"
              icon="i-lucide-info"
              :title="t('festival.control.no-counts')"
            />
            <ul class="grid grid-cols-2 gap-3 lg:grid-cols-5">
              <FestivalControlTile
                v-for="tile in d.tiles"
                :key="tile.spaceId"
                :tile="tile"
                :counting="d.counting"
              />
            </ul>
          </template>
        </div>
      </template>
    </DataBoundary>
  </PageLive>
</template>
