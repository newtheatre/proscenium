<!-- The signed-in person's open tasks (S13, S14): across their productions on My productions, or one
     production's on its workspace Overview. Ticked in place with Undo; overdue ones first and marked. -->
<script setup lang="ts">
import type { MyTask, MyTaskProduction } from '../composables/useMyTasks'

const props = defineProps<{ productions: MyTaskProduction[], showProduction?: boolean, limit?: number, more?: string }>()
const { t } = useT()
const { day, dayNamed } = useDates()
const key = computed(() => props.productions.map(p => p.id).join(','))
const { tasks, tick } = await useMyTasks(() => props.productions, key.value)
const shown = computed(() => props.limit ? tasks.value.slice(0, props.limit) : tasks.value)
const describe = (x: MyTask) => [
  x.task.dueOn ? t('productions.tasks.due-on', { date: day(x.task.dueOn) }) : t('productions.tasks.undated'),
  props.showProduction ? x.production.title : null,
].filter(Boolean).join(' · ')
</script>

<template>
  <PageSection
    :title="t('productions.my-tasks.title')"
    :description="tasks.length ? t('productions.my-tasks.count', { count: tasks.length }) : undefined"
  >
    <template
      v-if="more && tasks.length"
      #actions
    >
      <UButton
        :label="t('productions.my-tasks.all')"
        :to="more"
        color="neutral"
        variant="ghost"
        trailing-icon="i-lucide-arrow-right"
      />
    </template>
    <EmptyState
      v-if="!tasks.length"
      icon="i-lucide-list-checks"
      :title="t('productions.tasks.empty.mine')"
      :description="t('productions.my-tasks.empty-help')"
    />
    <RecordList
      v-else
      :label="t('productions.my-tasks.title')"
      flush
    >
      <RecordListItem
        v-for="x in shown"
        :key="x.task.id"
        :description="describe(x)"
      >
        <template #leading>
          <UCheckbox
            :model-value="false"
            :aria-label="t('productions.tasks.tick', { title: x.task.title })"
            @update:model-value="tick(x)"
          />
        </template>
        <template #name>
          {{ x.task.title }}
        </template>
        <StatusBadge
          v-if="x.overdue"
          tone="danger"
          :label="t('productions.tasks.overdue', { date: dayNamed(x.task.dueOn!) })"
        />
        <UBadge
          v-else-if="x.task.kind === 'milestone'"
          :label="t('productions.tasks.kind-milestone')"
          color="neutral"
          variant="subtle"
        />
      </RecordListItem>
    </RecordList>
  </PageSection>
</template>
