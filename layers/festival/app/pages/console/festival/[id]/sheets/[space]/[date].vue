<!-- A venue-day sheet (C5, VD-2 to VD-5): the running order, other modules' sections and the day's
     notes, read live. Printing gives a branded A4 sheet (PrintSheet) with the time it was printed. -->
<script setup lang="ts">
import type { Sheet } from '../../../../../../../shared/sheet'

definePageMeta({ layout: 'console' })

const { t } = useT()
const { dayNamed, time } = useDates()
const route = useRoute()
const path = computed(() => `/api/festival/sheet/${encodeURIComponent(String(route.params.id))}/${encodeURIComponent(String(route.params.space))}/${encodeURIComponent(String(route.params.date))}`)
const { data, status, error, refresh } = await useAPI<Sheet>(() => path.value, { key: `festival:sheet:${path.value}` })
const description = computed(() => data.value ? [dayNamed(data.value.operatingDay), data.value.venue === data.value.space ? null : data.value.venue, data.value.festival].filter(Boolean).join(' · ') : undefined)
const { printedAt, print } = usePrint(() => data.value ? `${data.value.space}, ${dayNamed(data.value.operatingDay)}` : t('festival.sheets.title'))
const actions = computed(() => [{ label: t('festival.sheet.print'), icon: 'i-lucide-printer', onSelect: print }])

useSeoMeta({ title: () => data.value ? `${data.value.space}, ${dayNamed(data.value.operatingDay)}` : t('festival.sheets.title') })
</script>

<template>
  <PageFrame
    :title="data?.space ?? t('festival.sheets.title')"
    :description="description"
    :trail="[{ label: t('festival.sheets.title'), to: `/console/festival/${route.params.id}/sheets` }]"
  >
    <template #primary>
      <PageActions :actions="actions" />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: d }">
        <PrintSheet
          :title="d.space"
          :subtitle="description"
          :printed-at="printedAt"
          class="space-y-8 print:space-y-4"
        >
          <template #head>
            <p class="text-sm">
              {{ t('festival.sheet.printed', { time: time(printedAt) }) }}
            </p>
          </template>
          <PageSection :title="t('festival.sheet.running.title')">
            <FestivalRunningOrder :items="d.running" />
          </PageSection>
          <PageSection
            v-for="s in d.sections"
            :key="s.id"
            :title="t(s.label)"
          >
            <FestivalSheetSection :section="s" />
          </PageSection>
          <PageSection :title="t('festival.sheet.notes.title')">
            <FestivalSheetNotes
              :notes="d.notes"
              :can-note="d.canNote"
              :post="`${path}/notes`"
              @added="refresh()"
            />
          </PageSection>
        </PrintSheet>
      </template>
    </DataBoundary>
  </PageFrame>
</template>
