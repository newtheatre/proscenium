<!-- A ranked contest (STV) on the ballot paper: the voter adds candidates to their order and moves
     them by dragging the handle, by its arrow keys, or from the row's menu. -->
<script setup lang="ts">
import type { PaperContest } from '../../shared/views'

const props = defineProps<{ contest: PaperContest }>()
const order = defineModel<string[]>({ required: true })

const { t } = useT()
const helpId = useId()
const nameOf = (id: string) => id === 'ron' ? t('elections.ballot.ron-short') : props.contest.candidates.find(c => c.id === id)?.ballotName ?? id
const unranked = computed(() => props.contest.options.filter(id => !order.value.includes(id)))

function moveTo(from: number, to: number) {
  if (to < 0 || to >= order.value.length || from === to) return
  const next = [...order.value]
  next.splice(to, 0, next.splice(from, 1)[0]!)
  order.value = next
}
const add = (id: string) => { order.value = [...order.value, id] }
const remove = (id: string) => { order.value = order.value.filter(x => x !== id) }
async function onKey(event: KeyboardEvent, id: string) {
  const step = ({ ArrowUp: -1, ArrowDown: 1 } as Record<string, number>)[event.key]
  if (!step) return
  event.preventDefault()
  const from = order.value.indexOf(id)
  moveTo(from, from + step)
  await nextTick()
  document.querySelector<HTMLElement>(`[data-drag-handle="${CSS.escape(id)}"]`)?.focus()
}
</script>

<template>
  <div class="space-y-4">
    <p class="text-sm">
      {{ t('elections.ballot.ranked-help') }}
    </p>
    <p
      v-if="contest.options.includes('ron')"
      class="text-sm text-muted"
    >
      {{ t('elections.ballot.ron-help') }}
    </p>
    <SortableList
      v-if="order.length"
      :label="t('elections.ballot.your-order', { title: contest.title })"
      @reorder="m => order[m.from] === m.id && moveTo(m.from, m.to)"
    >
      <SortableRow
        v-for="(id, i) in order"
        :id="id"
        :key="id"
        :index="i"
        :name="t('elections.ballot.ranked-as', { place: i + 1, name: nameOf(id) })"
      >
        <template #leading>
          <IconButton
            :data-drag-handle="id"
            icon="i-lucide-grip-vertical"
            class="cursor-grab touch-none"
            size="sm"
            :label="t('elections.ballot.move', { name: nameOf(id) })"
            :aria-describedby="helpId"
            @keydown="onKey($event, id)"
          />
        </template>
        <template #trailing>
          <RowActions
            :label="t('elections.ballot.actions-for', { name: nameOf(id) })"
            :items="[
              { label: t('elections.ballot.move-up'), icon: 'i-lucide-arrow-up', disabled: i === 0, onSelect: () => moveTo(i, i - 1) },
              { label: t('elections.ballot.move-down'), icon: 'i-lucide-arrow-down', disabled: i === order.length - 1, onSelect: () => moveTo(i, i + 1) },
              { label: t('elections.ballot.remove'), icon: 'i-lucide-x', onSelect: () => remove(id) },
            ]"
          />
        </template>
      </SortableRow>
    </SortableList>
    <span
      :id="helpId"
      class="sr-only"
    >{{ t('elections.ballot.move-keys') }}</span>
    <div
      v-if="unranked.length"
      class="space-y-2"
    >
      <p class="text-sm font-medium">
        {{ order.length ? t('elections.ballot.not-ranked') : t('elections.ballot.candidates') }}
      </p>
      <ul class="flex flex-wrap gap-2">
        <li
          v-for="id in unranked"
          :key="id"
        >
          <UButton
            icon="i-lucide-plus"
            color="neutral"
            variant="outline"
            :label="nameOf(id)"
            :aria-label="t('elections.ballot.add', { name: nameOf(id), place: order.length + 1 })"
            @click="add(id)"
          />
        </li>
      </ul>
    </div>
  </div>
</template>
