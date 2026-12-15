<!-- K7's grid: people down, competencies across, a word and a shape in every cell. A person's name
     opens their training on their account page. -->
<script setup lang="ts">
import type { MatrixPage } from '../composables/useMatrix'

defineProps<{ matrix: MatrixPage }>()
const { t } = useT()
const look = useCellWords()
</script>

<template>
  <div class="overflow-x-auto rounded-md border border-default">
    <table class="w-full text-sm">
      <caption class="sr-only">
        {{ t('training.matrix.caption') }}
      </caption>
      <thead class="bg-elevated/50">
        <tr>
          <th
            scope="col"
            class="px-3 py-2 text-start font-medium"
          >
            {{ t('training.matrix.person') }}
          </th>
          <th
            v-for="c in matrix.columns"
            :key="c.id"
            scope="col"
            class="px-3 py-2 text-start font-medium whitespace-nowrap"
          >
            {{ c.title }}
          </th>
        </tr>
      </thead>
      <tbody class="divide-y divide-default">
        <tr
          v-for="row in matrix.rows"
          :key="row.id"
        >
          <th
            scope="row"
            class="px-3 py-2 text-start font-normal whitespace-nowrap"
          >
            <ULink
              :to="`/console/people/${encodeURIComponent(row.id)}?tab=training.account`"
              class="text-highlighted hover:underline"
            >
              {{ row.name ?? t('training.records-list.unnamed') }}
            </ULink>
          </th>
          <td
            v-for="c in matrix.columns"
            :key="c.id"
            class="px-3 py-2 whitespace-nowrap"
          >
            <span class="inline-flex items-center gap-1.5">
              <UIcon
                :name="look(row.cells[c.id]!).icon"
                :class="look(row.cells[c.id]!).tone"
                class="size-4 shrink-0"
                aria-hidden="true"
              />
              {{ look(row.cells[c.id]!).label }}
            </span>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
