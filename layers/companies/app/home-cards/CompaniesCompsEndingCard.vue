<!-- The console home card for complimentary tickets arrangements ending soon (part 13, CT10), each
     linking to its company. -->
<script setup lang="ts">
import type { CompArrangementEnding } from '../../shared/views'

defineProps<{ count?: number }>()
const { t } = useT()
const dates = useDates()
const { data } = await useAPI<{ ending: CompArrangementEnding[] }>('/api/companies/comps/ending', { key: 'companies:comps-ending', default: () => ({ ending: [] }) })
</script>

<template>
  <div class="space-y-3">
    <p class="font-medium">
      {{ t('companies.home-card.comps-ending', { count: count ?? 0 }) }}
    </p>
    <ul class="space-y-1 text-sm">
      <li
        v-for="a in data?.ending ?? []"
        :key="a.companyId"
      >
        <ULink
          :to="`/console/companies/${encodeURIComponent(a.companyId)}`"
          class="text-highlighted hover:underline"
        >
          {{ t('companies.home-card.comps-ending-line', { name: a.name, date: dates.day(a.endsOn) }) }}
        </ULink>
      </li>
    </ul>
  </div>
</template>
