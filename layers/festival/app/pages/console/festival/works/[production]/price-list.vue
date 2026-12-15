<!-- A production's price list (FE-25): works by location, each with title, artist and price, "Sold"
     or "Not for sale". Withdrawn works are left out. -->
<script setup lang="ts">
import type { Work } from '../../../../../../shared/works'

definePageMeta({ layout: 'console' })

const { t } = useT()
const { language } = useDates()
const { data, status, error, refresh, printed, price, actions, back, printedAt } = await usePrintedWorks(() => t('festival.works.price-list'))
const byLocation = computed(() => {
  const out = new Map<string, Work[]>()
  for (const w of printed.value) out.set(w.location ?? '', [...out.get(w.location ?? '') ?? [], w])
  return [...out].sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b, language.value, { numeric: true })))
})

useSeoMeta({ title: () => t('festival.works.price-list') })
</script>

<template>
  <PageFrame
    :title="t('festival.works.price-list')"
    :description="data?.title"
    :trail="back"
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
      <EmptyState
        v-if="!byLocation.length"
        icon="i-lucide-list"
        :title="t('festival.works.none')"
      />
      <PrintSheet
        v-else
        :title="t('festival.works.price-list')"
        :subtitle="data?.title"
        :printed-at="printedAt"
        class="space-y-6"
      >
        <PageSection
          v-for="[location, list] in byLocation"
          :key="location"
          :title="location || t('festival.works.no-location')"
        >
          <table class="w-full border-collapse text-sm">
            <caption class="sr-only">
              {{ location || t('festival.works.no-location') }}
            </caption>
            <thead>
              <tr class="border-b-2 border-default print:border-black">
                <th class="py-2 pe-3 text-start">
                  {{ t('festival.works.form.title') }}
                </th>
                <th class="py-2 pe-3 text-start">
                  {{ t('festival.works.form.artist') }}
                </th>
                <th class="py-2 text-end">
                  {{ t('festival.works.form.price') }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="w in list"
                :key="w.id"
                class="border-b border-default print:border-black"
              >
                <td class="py-2 pe-3 font-medium">
                  {{ w.title }}
                </td>
                <td class="py-2 pe-3">
                  {{ w.artistName }}
                </td>
                <td class="py-2 text-end tabular-nums">
                  {{ price(w) }}
                </td>
              </tr>
            </tbody>
          </table>
        </PageSection>
      </PrintSheet>
    </DataBoundary>
  </PageFrame>
</template>
