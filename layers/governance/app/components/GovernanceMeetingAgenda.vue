<!-- The agenda (GV-23.2): items in order, each with its presenter, marked when members only (M8).
     "Matters arising" lists the body's open actions from earlier meetings, overdue ones marked. Until the meeting is held a manager adds,
     changes and removes items and puts them in order by dragging, the handle's arrow keys or the menu. -->
<script setup lang="ts">
import type { ActionRow, MeetingItem } from '../../shared/governance'

const props = defineProps<{ items: MeetingItem[], arising: ActionRow[], editable: boolean }>()
const emit = defineEmits<{ add: [], edit: [item: MeetingItem], remove: [item: MeetingItem], move: [item: MeetingItem, to: number] }>()
const { t } = useT()
const { day } = useDates()
const line = (i: MeetingItem) => [i.presenter, i.notes].filter(Boolean).join(' · ')
const arisingLine = (a: ActionRow) => [a.owner, a.dueOn ? t('governance.actions-list.due', { date: day(a.dueOn) }) : null, a.overdue ? t('governance.actions-list.overdue') : null].filter(Boolean).join(' · ')

function onReorder({ id, from, to }: { id: string, from: number, to: number }) {
  const item = props.items[from]
  if (item?.id === id) emit('move', item, to)
}
async function onHandleKey(event: KeyboardEvent, item: MeetingItem, at: number) {
  const to = at + (event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0)
  if (to === at) return
  event.preventDefault()
  if (to < 0 || to >= props.items.length) return
  emit('move', item, to)
  await nextTick()
  document.querySelector<HTMLElement>(`[data-drag-handle="${item.id}"]`)?.focus()
}
const menu = (item: MeetingItem, at: number) => [
  [{ label: t('governance.agenda.edit'), icon: 'i-lucide-pencil', onSelect: () => emit('edit', item) }],
  [
    ...at > 0 ? [{ label: t('governance.agenda.move-up'), icon: 'i-lucide-arrow-up', onSelect: () => emit('move', item, at - 1) }] : [],
    ...at < props.items.length - 1 ? [{ label: t('governance.agenda.move-down'), icon: 'i-lucide-arrow-down', onSelect: () => emit('move', item, at + 1) }] : [],
  ],
  [{ label: t('governance.agenda.remove'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => emit('remove', item) }],
].filter(group => group.length)
</script>

<template>
  <PageSection :title="t('governance.agenda.heading')">
    <template
      v-if="editable"
      #actions
    >
      <UButton
        color="neutral"
        variant="outline"
        icon="i-lucide-plus"
        :label="t('governance.agenda.add')"
        @click="emit('add')"
      />
    </template>
    <EmptyState
      v-if="!items.length"
      icon="i-lucide-list-ordered"
      :title="t('governance.agenda.none')"
    />
    <SortableList
      v-else
      :label="t('governance.agenda.heading')"
      @reorder="onReorder"
    >
      <SortableRow
        v-for="(item, i) in items"
        :id="item.id"
        :key="item.id"
        :index="i"
        :name="t('governance.agenda.numbered', { n: i + 1, title: item.title })"
        :description="line(item) || undefined"
      >
        <template
          v-if="editable"
          #leading
        >
          <IconButton
            :data-drag-handle="item.id"
            icon="i-lucide-grip-vertical"
            size="sm"
            class="cursor-grab touch-none"
            :label="t('governance.agenda.order-handle', { title: item.title })"
            aria-describedby="governance-agenda-order-help"
            @keydown="onHandleKey($event, item, i)"
          />
        </template>
        <template
          v-if="item.standard === 'matters_arising'"
          #below
        >
          <ul
            v-if="arising.length"
            class="mt-1 space-y-1 text-sm text-muted"
          >
            <li
              v-for="a in arising"
              :key="a.id"
            >
              {{ a.words }} <span>({{ arisingLine(a) }})</span>
            </li>
          </ul>
          <p
            v-else
            class="mt-1 text-sm text-muted"
          >
            {{ t('governance.agenda.nothing-arising') }}
          </p>
        </template>
        <StatusBadge
          v-if="item.reserved"
          tone="neutral"
          :label="t('governance.agenda.members-only')"
        />
        <RowActions
          v-if="editable"
          :items="menu(item, i)"
          :label="t('governance.agenda.item-actions', { title: item.title })"
        />
      </SortableRow>
    </SortableList>
    <p
      v-if="editable && items.length > 1"
      id="governance-agenda-order-help"
      class="text-xs text-muted"
    >
      {{ t('governance.agenda.order-help') }}
    </p>
  </PageSection>
</template>
