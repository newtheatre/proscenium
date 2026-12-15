<!-- C2's Timetable columns section (FE-12): spaces with performances in the season first, dragged
     into order left to right, each with a short label, a colour and whether it shows. -->
<script setup lang="ts">
import { LIMITS } from '../../shared/festival'
import type { FestivalColumn, FestivalView } from '../../shared/festival'

const props = defineProps<{ festival: FestivalView, disabled?: boolean }>()
const emit = defineEmits<{ saved: [] }>()
const { t } = useT()
const { refusal, send } = useFestivalSave(() => props.festival.id, () => emit('saved'))
const saving = ref(false)

type Editing = Omit<FestivalColumn, 'shortLabel' | 'colour'> & { shortLabel: string, colour: string }
const columns = ref<Editing[]>([])
watch(() => props.festival.columns, (c) => { columns.value = c.map(col => ({ ...col, shortLabel: col.shortLabel ?? '', colour: col.colour ?? '' })) }, { immediate: true })

function move(from: number, to: number) {
  if (to < 0 || to >= columns.value.length) return
  const [moved] = columns.value.splice(from, 1)
  columns.value.splice(to, 0, moved!)
}

const rowActions = (i: number) => [[
  { label: t('festival.columns.left'), icon: 'i-lucide-arrow-up', disabled: i === 0, onSelect: () => move(i, i - 1) },
  { label: t('festival.columns.right'), icon: 'i-lucide-arrow-down', disabled: i === columns.value.length - 1, onSelect: () => move(i, i + 1) },
]]

const EARLIER = ['ArrowUp', 'ArrowLeft']
const LATER = ['ArrowDown', 'ArrowRight']
function onHandleKey(event: KeyboardEvent, i: number) {
  if (EARLIER.includes(event.key)) move(i, i - 1)
  else if (LATER.includes(event.key)) move(i, i + 1)
  else return
  event.preventDefault()
}

const describe = (c: Editing) => [c.venueName, t('festival.columns.performances', { count: c.performances })].join(' · ')

async function save() {
  saving.value = true
  await send('/columns', 'PUT', { columns: columns.value.map(c => ({ spaceId: c.spaceId, shortLabel: c.shortLabel || null, colour: c.colour || null, shown: c.shown })) }, t('festival.columns.saved'))
  saving.value = false
}
</script>

<template>
  <div class="space-y-4">
    <RefusalNotice :refusal="refusal" />
    <EmptyState
      v-if="!columns.length"
      icon="i-lucide-columns-3"
      :title="t('festival.columns.empty.title')"
      :description="t('festival.columns.empty.description')"
    />
    <SortableList
      v-else
      :label="t('festival.columns.title')"
      @reorder="m => move(m.from, m.to)"
    >
      <SortableRow
        v-for="(c, i) in columns"
        :id="c.spaceId"
        :key="c.spaceId"
        :index="i"
        :name="c.spaceName"
        :description="describe(c)"
        :muted="!c.shown"
        align="start"
      >
        <template
          v-if="!disabled"
          #leading
        >
          <IconButton
            :data-drag-handle="c.spaceId"
            icon="i-lucide-grip-vertical"
            size="sm"
            class="cursor-grab touch-none"
            :label="t('festival.columns.handle', { space: c.spaceName })"
            @keydown="onHandleKey($event, i)"
          />
        </template>
        <template #below>
          <div class="mt-2 flex flex-wrap items-end gap-3">
            <UFormField :label="t('festival.columns.short-label')">
              <UInput
                v-model="c.shortLabel"
                :maxlength="LIMITS.shortLabel"
                :placeholder="c.spaceName"
                :disabled="disabled"
              />
            </UFormField>
            <UFormField
              :label="t('festival.columns.colour')"
              :help="c.faint ? t('festival.columns.faint') : undefined"
            >
              <FieldColour
                v-model="c.colour"
                :disabled="disabled"
              />
            </UFormField>
            <USwitch
              v-model="c.shown"
              :label="t('festival.columns.shown')"
              :disabled="disabled"
            />
          </div>
        </template>
        <RowActions
          v-if="!disabled"
          :label="t('festival.columns.actions', { space: c.spaceName })"
          :items="rowActions(i)"
        />
      </SortableRow>
    </SortableList>
    <UButton
      v-if="!disabled && columns.length"
      :loading="saving"
      :label="t('festival.columns.save')"
      color="neutral"
      variant="outline"
      @click="save"
    />
  </div>
</template>
