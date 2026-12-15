<!-- Festivals (C1): each season that is a festival, with its state and days, and the seasons that
     may become one, which offer "Make a festival" to those who may. -->
<script setup lang="ts">
import type { FestivalListItem } from '../../../../shared/festival'

definePageMeta({ layout: 'console' })

const { t } = useT()
const { span } = useDates()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const { data, status, error, refresh } = await useAPI<{ items: FestivalListItem[] }>('/api/festival/festivals', { key: 'festival:festivals' })
const TONES = { draft: 'neutral', announced: 'success', archived: 'neutral' } as const
// The same words as the festival's own page: an announced festival reads Running on its days and Over after.
function badge(f: NonNullable<FestivalListItem['festival']>) {
  if (f.state === 'announced' && f.running) return { tone: 'success' as const, label: t('festival.state.running') }
  if (f.state === 'announced' && f.over) return { tone: 'neutral' as const, label: t('festival.state.over') }
  return { tone: TONES[f.state], label: t(`festival.state.${f.state}`) }
}
const making = ref<string | null>(null)

function describe(item: FestivalListItem): string {
  const f = item.festival
  if (!f) return span(item.season.startsOn, item.season.endsOn)
  if (!f.firstDay || !f.lastDay) return t('festival.list.no-days')
  return [span(f.firstDay, f.lastDay), t('festival.list.days', { count: f.days })].join(' · ')
}

async function make(item: FestivalListItem) {
  making.value = item.season.id
  try {
    const made = await $api<{ festivalId: string }>('/api/festival/festivals', { method: 'POST', body: { seasonId: item.season.id } })
    await navigateTo(`/console/festival/${made.festivalId}`)
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, color: 'error' })
    await refresh()
  }
  finally {
    making.value = null
  }
}

useSeoMeta({ title: () => t('festival.navigation.festivals.label') })
</script>

<template>
  <PageFrame :title="t('festival.navigation.festivals.label')">
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="data && !data.items.length"
        :title="t('festival.list.empty.title')"
        :description="t('festival.list.empty.description')"
        icon="i-lucide-tent"
      />
      <RecordList v-else-if="data">
        <RecordListItem
          v-for="item in data.items"
          :key="item.season.id"
          :to="item.festival ? `/console/festival/${item.festival.id}${item.sheetsOnly ? '/sheets' : ''}` : undefined"
          icon="i-lucide-tent"
          :name="item.season.name"
          :description="describe(item)"
          :muted="!item.festival"
        >
          <template #trailing>
            <StatusBadge
              v-if="item.festival"
              v-bind="badge(item.festival)"
            />
            <UButton
              v-else-if="item.mayCreate"
              :label="t('festival.make')"
              :aria-label="t('festival.make-for', { season: item.season.name })"
              icon="i-lucide-plus"
              color="neutral"
              variant="outline"
              size="sm"
              :loading="making === item.season.id"
              @click="make(item)"
            />
          </template>
        </RecordListItem>
      </RecordList>
    </DataBoundary>
  </PageFrame>
</template>
