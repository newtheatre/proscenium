<!-- Screen 11 (PP-23): the spaces on the planning board, left to right, each with its changeover and
     the tech features it offers; spaces taken off the board fold away below. Reached from the board's
     cog as well as Admin. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { PlanningSpace } from '../../../../../shared/spaces'
import { changeoverMinutes } from '../../../../../shared/spaces'

const { t } = useT()
const { data, status, error, refresh, onBoard, offBoard, moved, place, onHandleKey, setOnBoard } = await useSpaceSetUp()
const showOff = ref(false)
const editing = ref<PlanningSpace | null>(null)
const open = ref(false)
const rule = computed(() => ({ changeoverMinutes: data.value?.changeoverMinutes ?? 0, turnaroundMinutes: data.value?.turnaroundMinutes ?? 0, needs: data.value?.needs ?? [] }))

function describe(s: PlanningSpace): string {
  const minutes = changeoverMinutes(s.changeoverMinutes, rule.value.changeoverMinutes, rule.value.turnaroundMinutes)
  const own = s.changeoverMinutes ?? rule.value.changeoverMinutes
  const changeover = minutes > own
    ? t('programme-planning.spaces.changeover-raised', { count: minutes })
    : t(s.changeoverMinutes === null ? 'programme-planning.spaces.changeover-default' : 'programme-planning.spaces.changeover-own', { count: minutes })
  const labels = s.featureIds.map(id => rule.value.needs.find(n => n.id === id)?.label).filter(Boolean)
  return [s.venue, changeover, labels.length ? labels.join(', ') : null].filter(Boolean).join(' · ')
}
function edit(s: PlanningSpace) {
  editing.value = s
  open.value = true
}
const actions = (s: PlanningSpace, i: number): DropdownMenuItem[][] => [
  [{ label: t('programme-planning.spaces.edit'), icon: 'i-lucide-pencil', onSelect: () => edit(s) }],
  ...(s.onBoard
    ? [[
        { label: t('programme-planning.spaces.move-up'), icon: 'i-lucide-arrow-left', disabled: i === 0, onSelect: () => { void place(i, i - 1) } },
        { label: t('programme-planning.spaces.move-down'), icon: 'i-lucide-arrow-right', disabled: i === onBoard.value.length - 1, onSelect: () => { void place(i, i + 1) } },
      ], [{ label: t('programme-planning.spaces.take-off'), icon: 'i-lucide-eye-off', onSelect: () => setOnBoard(s, false) }]]
    : [[{ label: t('programme-planning.spaces.put-on'), icon: 'i-lucide-eye', onSelect: () => setOnBoard(s, true) }]]),
]

useSeoMeta({ title: () => t('programme-planning.navigation.spaces.label') })
</script>

<template>
  <PageFrame
    :title="t('programme-planning.navigation.spaces.label')"
    :description="t('programme-planning.spaces.description')"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <div class="space-y-4">
        <EmptyState
          v-if="!data?.spaces.length"
          :title="t('programme-planning.spaces.none.title')"
          :description="t('programme-planning.spaces.none.description')"
          icon="i-lucide-door-open"
        />
        <SortableList
          v-if="onBoard.length"
          :label="t('programme-planning.spaces.on-board')"
          @reorder="({ from, to }) => place(from, to)"
        >
          <SortableRow
            v-for="(s, i) in onBoard"
            :id="s.id"
            :key="s.id"
            :index="i"
            :name="s.name"
            :description="describe(s)"
          >
            <template #leading>
              <IconButton
                v-if="onBoard.length > 1"
                :data-drag-handle="s.id"
                icon="i-lucide-grip-vertical"
                size="sm"
                class="cursor-grab touch-none"
                :label="t('programme-planning.spaces.drag', { name: s.name })"
                aria-describedby="planning-spaces-order-help"
                @keydown="onHandleKey($event, i)"
              />
            </template>
            <RowActions
              :items="actions(s, i)"
              :label="t('programme-planning.spaces.actions-for', { name: s.name })"
            />
          </SortableRow>
        </SortableList>
        <span
          id="planning-spaces-order-help"
          class="sr-only"
        >{{ t('programme-planning.spaces.order-help') }}</span>
        <span
          class="sr-only"
          aria-live="polite"
        >{{ moved }}</span>
        <CollapsibleDivider
          v-model:open="showOff"
          :label="t('programme-planning.spaces.off-board')"
          :count="offBoard.length"
        >
          <RecordList :label="t('programme-planning.spaces.off-board')">
            <RecordListItem
              v-for="s in offBoard"
              :key="s.id"
              :name="s.name"
              :description="describe(s)"
              muted
            >
              <RowActions
                :items="actions(s, -1)"
                :label="t('programme-planning.spaces.actions-for', { name: s.name })"
              />
            </RecordListItem>
          </RecordList>
        </CollapsibleDivider>
      </div>
    </DataBoundary>
    <ProgrammePlanningSpaceDialog
      v-model:open="open"
      :space="editing"
      :rule="rule"
      @changed="refresh()"
    />
  </PageFrame>
</template>
