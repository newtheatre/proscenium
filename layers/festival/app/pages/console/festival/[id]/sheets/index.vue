<!-- Venue-day sheets (C4, VD-1): every festival day, and under it each space with a column or a
     performance that day, opening that space's sheet. -->
<script setup lang="ts">
import type { SheetListing } from '../../../../../../shared/sheet'

definePageMeta({ layout: 'console' })

const { t } = useT()
const { dayNamed } = useDates()
const route = useRoute()
const id = computed(() => String(route.params.id))
const { data, status, error, refresh } = await useAPI<{ festivalId: string, festival: string, sheets: SheetListing[] }>(() => `/api/festival/sheet/${encodeURIComponent(id.value)}`, { key: `festival:sheets:${id.value}` })
const byDay = computed(() => {
  const out = new Map<string, SheetListing[]>()
  for (const s of data.value?.sheets ?? []) out.set(s.operatingDay, [...out.get(s.operatingDay) ?? [], s])
  return [...out]
})

useSeoMeta({ title: () => t('festival.sheets.title') })
</script>

<template>
  <PageFrame
    :title="t('festival.sheets.title')"
    :description="data?.festival"
    :trail="[{ label: t('festival.navigation.festivals.label'), to: '/console/festival' }]"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!byDay.length"
        :title="t('festival.sheets.empty.title')"
        :description="t('festival.sheets.empty.description')"
        icon="i-lucide-clipboard-list"
      />
      <div
        v-else
        class="space-y-8"
      >
        <PageSection
          v-for="[day, sheets] in byDay"
          :key="day"
          :title="dayNamed(day)"
        >
          <RecordList flush>
            <RecordListItem
              v-for="s in sheets"
              :key="s.spaceId"
              :to="`/console/festival/${id}/sheets/${s.spaceId}/${day}`"
              icon="i-lucide-clipboard-list"
              :name="s.space"
              :description="[s.venue === s.space ? null : s.venue, t('festival.sheets.performances', { count: s.performances })].filter(Boolean).join(' · ')"
            />
          </RecordList>
        </PageSection>
      </div>
    </DataBoundary>
  </PageFrame>
</template>
