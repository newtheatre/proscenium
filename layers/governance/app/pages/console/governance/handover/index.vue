<!-- Handover (GV-12 to GV-14): the packs a person may open, open and ready ones first. A manager sees
     every post's; a holder sees the packs they are handing over or receiving. -->
<script setup lang="ts">
import type { PackListRow } from '../../../../../server/handover/detail'

definePageMeta({ layout: 'console' })

const { t } = useT()
const { day } = useDates()
const { data, status, error, refresh } = await useAPI<{ packs: PackListRow[] }>('/api/governance/handover', { key: 'governance:handover' })
const TONES = { open: 'warning', ready: 'info', received: 'success' } as const
const line = (p: PackListRow) => [t('governance.handover-list.year', { from: day(p.yearFrom) }), p.outgoing ? t('governance.handover-list.from', { name: p.outgoing }) : t('governance.handover-list.vacant')].join(' · ')
</script>

<template>
  <PageFrame :title="t('governance.navigation.handover.label')">
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!data?.packs.length"
        icon="i-lucide-package-open"
        :title="t('governance.handover-list.none.title')"
        :description="t('governance.handover-list.none.description')"
      />
      <RecordList
        v-else
        :label="t('governance.navigation.handover.label')"
      >
        <RecordListItem
          v-for="p in data.packs"
          :key="p.id"
          :to="`/console/governance/handover/${encodeURIComponent(p.id)}`"
          icon="i-lucide-package-open"
          :name="p.postName"
          :description="line(p)"
          :muted="p.state === 'received'"
        >
          <StatusBadge
            :tone="TONES[p.state]"
            :label="t(`governance.handover-states.${p.state}`)"
          />
        </RecordListItem>
      </RecordList>
    </DataBoundary>
  </PageFrame>
</template>
