<!-- Arranging pinned rows (UI-49): each moves up or down from its menu or by its handle, or is
     unpinned. Every change saves at once, so there is no Save button. -->
<script setup lang="ts">
import { pinnedRows } from '../../shared/navigation-pins'

const open = defineModel<boolean>('open', { default: false })
const { t } = useT()
const { pins, groups, move, unpin } = useConsolePins()
const rows = computed(() => pinnedRows(groups.value, pins.value).map(r => ({ id: r.id, label: t(r.area?.label ?? r.tabs[0]!.label), icon: r.area?.icon ?? r.tabs[0]!.icon })))
watch(() => rows.value.length, (count) => { if (!count) open.value = false })

const actions = (id: string, i: number) => [[
  { label: t('core.console.pins.move-up'), icon: 'i-lucide-arrow-up', disabled: i === 0, onSelect: () => move(id, -1) },
  { label: t('core.console.pins.move-down'), icon: 'i-lucide-arrow-down', disabled: i === rows.value.length - 1, onSelect: () => move(id, 1) },
], [
  { label: t('core.console.pins.unpin-row'), icon: 'i-lucide-pin-off', onSelect: () => unpin(id) },
]]
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('core.console.pins.arrange')"
    :description="t('core.console.pins.arrange.description')"
  >
    <template #body>
      <SortableList
        :label="t('core.console.pins.label')"
        @reorder="m => move(m.id, m.to - m.from)"
      >
        <SortableRow
          v-for="(row, i) in rows"
          :id="row.id"
          :key="row.id"
          :index="i"
          :name="row.label"
        >
          <template #leading>
            <IconButton
              :data-drag-handle="row.id"
              icon="i-lucide-grip-vertical"
              size="sm"
              class="cursor-grab touch-none"
              :label="t('core.console.pins.handle', { entry: row.label })"
            />
            <UIcon
              :name="row.icon"
              class="size-4 shrink-0 text-muted"
            />
          </template>
          <RowActions
            :label="t('core.console.pins.actions', { entry: row.label })"
            :items="actions(row.id, i)"
          />
        </SortableRow>
      </SortableList>
    </template>
  </UModal>
</template>
