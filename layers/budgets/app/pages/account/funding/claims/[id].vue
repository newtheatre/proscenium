<!-- A company contact's claim against a funding award (BC-39): items charge the award's line, each
     with a receipt or a reason, and it is paid to the company. The claim itself is BudgetsClaimPage. -->
<script setup lang="ts">
interface Choices { lines: { id: string, name: string, budgetId: string, budgetName: string, currency: string }[], categories: { id: string, name: string, description: string }[] }
const { data: choices } = await useAPI<Choices>('/api/budgets/claims/choices', { key: 'budgets:claim-choices' })
</script>

<template>
  <BudgetsClaimPage
    side="account"
    :choices="choices ?? null"
  />
</template>
