<!-- Actions in a list (GV-29): what is to be done, its owner and due date, open ones first and overdue
     first. Overdue and "Needs a new owner" (X4) are marked; done and dropped ones read muted. -->
<script setup lang="ts">
import type { ActionRow } from '../../shared/governance'

const props = defineProps<{ actions: ActionRow[], label: string, edit?: boolean, close?: boolean, showMeeting?: boolean, flush?: boolean }>()
const emit = defineEmits<{ edit: [action: ActionRow], close: [action: ActionRow, state: 'done' | 'dropped'] }>()
const { t } = useT()
const { day } = useDates()
const line = (a: ActionRow) => [
  a.owner,
  a.dueOn ? t('governance.actions-list.due', { date: day(a.dueOn) }) : t('governance.actions-list.no-date'),
  props.showMeeting ? a.meetingTitle ?? a.bodyName : null,
].filter(Boolean).join(' · ')
const STATE_TONES = { open: 'info', done: 'success', dropped: 'neutral' } as const
function menu(a: ActionRow) {
  if (a.state !== 'open') return []
  return [
    ...props.edit ? [[{ label: t('governance.actions-list.edit'), icon: 'i-lucide-pencil', onSelect: () => emit('edit', a) }]] : [],
    ...props.close
      ? [[
          { label: t('governance.actions-list.mark-done'), icon: 'i-lucide-check', onSelect: () => emit('close', a, 'done') },
          { label: t('governance.actions-list.drop'), icon: 'i-lucide-x', onSelect: () => emit('close', a, 'dropped') },
        ]]
      : [],
  ]
}
</script>

<template>
  <RecordList
    :label="label"
    :flush="flush"
  >
    <RecordListItem
      v-for="a in actions"
      :key="a.id"
      icon="i-lucide-square-check-big"
      :name="a.words"
      :description="line(a)"
      :muted="a.state !== 'open'"
    >
      <StatusBadge
        v-if="a.overdue"
        tone="danger"
        :label="t('governance.actions-list.overdue')"
      />
      <StatusBadge
        v-if="a.needsNewOwner"
        tone="warning"
        :label="t('governance.actions-list.needs-new-owner')"
      />
      <StatusBadge
        v-if="a.state !== 'open'"
        :tone="STATE_TONES[a.state]"
        :label="t(`governance.action-states.${a.state}`)"
      />
      <RowActions
        v-if="menu(a).length"
        :items="menu(a)"
        :label="t('governance.actions-list.row-actions', { words: a.words })"
      />
    </RecordListItem>
  </RecordList>
</template>
