<!-- One module's section of a venue-day sheet (VD-3): its table, or "Not available just now" when it
     failed or was too slow, so the rest of the sheet still serves. -->
<script setup lang="ts">
import type { SheetSectionView } from '../../shared/sheet'

defineProps<{ section: SheetSectionView }>()
const { t } = useT()
</script>

<template>
  <p
    v-if="section.rows === null"
    class="text-muted print:text-black"
  >
    {{ t('festival.sheet.section.unavailable') }}
  </p>
  <p
    v-else-if="!section.rows.length"
    class="text-muted print:text-black"
  >
    {{ t('festival.sheet.section.empty') }}
  </p>
  <table
    v-else
    class="w-full border-collapse text-sm"
  >
    <caption class="sr-only">
      {{ t(section.label) }}
    </caption>
    <thead>
      <tr class="border-b-2 border-default print:border-black">
        <th
          v-for="c in section.columns"
          :key="c"
          class="py-2 pe-3 text-start"
        >
          {{ t(c) }}
        </th>
      </tr>
    </thead>
    <tbody>
      <tr
        v-for="(row, index) in section.rows"
        :key="index"
        class="border-b border-default align-top print:border-black"
      >
        <td
          v-for="(cell, c) in row"
          :key="c"
          class="py-2 pe-3"
        >
          {{ cell ?? '' }}
        </td>
      </tr>
    </tbody>
  </table>
</template>
