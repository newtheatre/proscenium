<!-- Notes on a settlement from other modules (BC-41), such as Budgets' funding awards: for information,
     never posted or taken off the balance. Staff get a link to each one's source. -->
<script setup lang="ts">
import type { SettlementPage } from '../../shared/views'

defineProps<{ notes: SettlementPage['notes'] }>()
const { t } = useT()
const { money } = useMoneyText()
</script>

<template>
  <PageSection
    v-if="notes.length"
    :title="t('companies.settlements.notes')"
    :description="t('companies.settlements.notes-help')"
  >
    <ul class="divide-y divide-default">
      <li
        v-for="(note, i) in notes"
        :key="i"
        class="flex items-center justify-between gap-4 py-2"
      >
        <ULink
          v-if="note.link"
          :to="note.link"
        >
          {{ note.label }}
        </ULink>
        <span v-else>{{ note.label }}</span>
        <span class="tabular-nums">{{ money(note.amountMinor, note.currency) }}</span>
      </li>
    </ul>
  </PageSection>
</template>
