<!-- K2's People tab: who holds this course now, soonest to lapse first, as K5 shows them; the whole
     list, its other views and its export are on K5. -->
<script setup lang="ts">
import type { RowStanding } from '../../server/console-people'

const props = defineProps<{ courseId: string }>()
interface Row { id: string, personId: string, name: string | null, standing: RowStanding, expiresAt: number | null }
const { t } = useT()
const { day } = useDates()
const { nameOf, pageOf } = useAccountName()
const { data, status, error, refresh } = await useAPI<{ rows: Row[], total: number }>('/api/training/console/records', { key: `training:course-people:${props.courseId}`, query: { course: props.courseId } })
const all = computed(() => `/console/training/people?course=${encodeURIComponent(props.courseId)}`)
const line = (r: Row) => r.expiresAt === null ? t('training.records-list.no-expiry') : t('training.person.until', { date: day(r.expiresAt) })
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: d }">
      <EmptyState
        v-if="!d.rows.length"
        icon="i-lucide-users"
        :title="t('training.course-people.none')"
        :action="{ label: t('training.course-people.all'), to: all }"
      />
      <div
        v-else
        class="space-y-3"
      >
        <RecordList :label="t('training.course-record.tab.people')">
          <RecordListItem
            v-for="r in d.rows"
            :key="r.id"
            icon="i-lucide-user"
            :to="pageOf(r.personId, id => `/console/people/${encodeURIComponent(id)}?tab=training.account`)"
            :name="nameOf(r.personId, r.name, t('training.records-list.unnamed'))"
            :description="line(r)"
          >
            <TrainingStatusBadge :status="r.standing" />
          </RecordListItem>
        </RecordList>
        <UButton
          variant="link"
          :to="all"
          :label="t('training.course-people.see-all', { count: d.total })"
        />
      </div>
    </template>
  </DataBoundary>
</template>
