<!-- Governance's card on My account for someone with open actions: how many, and how many overdue. -->
<script setup lang="ts">
import type { ActionRow } from '../../shared/governance'

const props = defineProps<{ headingId: string }>()
const { t } = useT()
const { data } = await useAPI<{ actions: ActionRow[] }>('/api/governance/actions/mine', { key: 'governance:my-actions' })
const open = computed(() => data.value?.actions.length ?? 0)
const overdue = computed(() => (data.value?.actions ?? []).filter(a => a.overdue).length)
</script>

<template>
  <AccountCard
    :heading-id="props.headingId"
    :title="t('governance.navigation.my-actions.label')"
    :description="overdue ? t('governance.my-actions.summary-overdue', { count: open, overdue }) : t('governance.my-actions.summary', { count: open })"
    to="/account/actions"
    icon="i-lucide-square-check-big"
  />
</template>
