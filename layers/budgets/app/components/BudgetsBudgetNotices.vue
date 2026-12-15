<!-- What a budget's page says above its figures: the note it was sent back or reopened with, that
     its proposer cannot also approve it, and that it is due to be closed. -->
<script setup lang="ts">
defineProps<{ state: 'draft' | 'proposed' | 'approved' | 'closed', note: string | null, ownProposal: boolean, canApprove: boolean, closeDue: boolean }>()

const { t } = useT()
</script>

<template>
  <UAlert
    v-if="note && (state === 'draft' || state === 'approved')"
    color="info"
    variant="subtle"
    icon="i-lucide-message-square"
    :title="t(state === 'draft' ? 'budgets.screens.budget.sent-back' : 'budgets.screens.budget.reopened')"
    :description="note"
  />
  <UAlert
    v-if="state === 'proposed' && ownProposal && canApprove"
    color="neutral"
    variant="subtle"
    icon="i-lucide-users"
    :title="t('budgets.screens.budget.own-proposal')"
  />
  <UAlert
    v-if="closeDue && canApprove"
    color="info"
    variant="subtle"
    icon="i-lucide-lock"
    :title="t('budgets.screens.close.due')"
    :description="t('budgets.screens.close.due-help')"
  />
</template>
