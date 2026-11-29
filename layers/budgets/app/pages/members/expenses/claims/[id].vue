<!-- A member's own claim (BC-19 to BC-24), with the lines, categories and payment routes they may
     choose. The claim itself is BudgetsClaimPage, shared with a company's claim on My account. -->
<script setup lang="ts">
import type { PayRoute } from '../../../../composables/useClaim'

interface Choices { lines: { id: string, name: string, budgetId: string, budgetName: string, currency: string }[], categories: { id: string, name: string, description: string }[], routes: { offered: PayRoute[], preset: PayRoute } }
const { data: choices } = await useAPI<Choices>('/api/budgets/expenses', { key: 'budgets:expenses' })
</script>

<template>
  <BudgetsClaimPage
    side="members"
    :choices="choices ?? null"
  />
</template>
