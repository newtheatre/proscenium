<!-- Your actions (GV-29.4): the open actions that are the person's own or their post's, overdue first.
     Each is marked done here, or dropped (confirmed) when it is no longer needed. -->
<script setup lang="ts">
import type { ActionRow } from '../../../../shared/governance'

const { t } = useT()
const { data, status, error, refresh } = await useAPI<{ actions: ActionRow[] }>('/api/governance/actions/mine', { key: 'governance:my-actions' })
const actions = useMeetingActions(refresh)
</script>

<template>
  <PageFrame
    :title="t('governance.navigation.my-actions.label')"
    :description="t('governance.my-actions.help')"
    :trail="[{ label: t('core.account.title'), to: '/account' }]"
    width="reading"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <RefusalNotice :refusal="actions.refusal.value" />
      <EmptyState
        v-if="!data?.actions.length"
        icon="i-lucide-square-check-big"
        :title="t('governance.my-actions.none.title')"
        :description="t('governance.my-actions.none.description')"
      />
      <GovernanceActionList
        v-else
        :actions="data.actions"
        :label="t('governance.navigation.my-actions.label')"
        close
        show-meeting
        @close="actions.close"
      />
    </DataBoundary>
  </PageFrame>
</template>
