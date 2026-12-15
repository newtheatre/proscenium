<!-- The Activity tab on a person's console page, for those who may read the audit log: what they did
     and what others did to their records, newest first, each opening the whole change. -->
<script setup lang="ts">
import type { PersonEntry } from '../../shared/activity'

const props = defineProps<{ recordId: string }>()
const { t } = useT()
const { dateTime } = useDates()
const words = useAuditWords()
const { data, status, error, refresh } = await useAPI<{ entries: PersonEntry[] }>(() => `/api/audit/accounts/${encodeURIComponent(props.recordId)}`, { key: `audit:account:${props.recordId}` })

const line = (e: PersonEntry) => [e.theirs ? t('audit.account.theirs') : t('audit.account.by', { who: words.who({ who: e.who ? { id: '', name: e.who } : null, actorKind: e.actorKind }) }), dateTime(e.at)].join(' · ')
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: d }">
      <PageSection
        :title="t('audit.account.title')"
        :description="t('audit.account.description')"
      >
        <template #actions>
          <UButton
            :to="`/admin/audit?person=${encodeURIComponent(recordId)}`"
            :label="t('audit.account.open-log')"
            icon="i-lucide-scroll-text"
            color="neutral"
            variant="outline"
          />
        </template>
        <RecordList
          v-if="d.entries.length"
          :label="t('audit.account.title')"
          flush
        >
          <RecordListItem
            v-for="(e, i) in d.entries"
            :key="i"
            :to="e.unitId ? `/admin/audit/${e.unitId}` : undefined"
            :icon="e.theirs ? 'i-lucide-user' : 'i-lucide-user-pen'"
            :name="words.entry(e)"
            :description="line(e)"
          />
        </RecordList>
        <EmptyState
          v-else
          :title="t('audit.account.empty')"
          :description="t('audit.account.empty-help')"
          icon="i-lucide-scroll-text"
        />
      </PageSection>
    </template>
  </DataBoundary>
</template>
