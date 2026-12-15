<!-- A checklist's items in order, each a tick or a reading with its unit. Rows move by dragging, by a
     handle's arrow keys or by the up and down buttons. -->
<script setup lang="ts">
import type { ChecklistFormItem } from '../composables/useChecklistForm'

const items = defineModel<ChecklistFormItem[]>('items', { required: true })

const { t } = useT()
const kinds = computed(() => (['tick', 'reading'] as const).map(value => ({ value, label: t(`front-of-house.checklists.kind.${value}`) })))
const move = (from: number, to: number) => moveChecklistItem(items.value, from, to)
// Arrow keys on the handle move the row and keep the focus on it.
async function onHandleKey(event: KeyboardEvent, key: string) {
  const by = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0
  if (!by) return
  event.preventDefault()
  const at = items.value.findIndex(x => x.key === key)
  move(at, at + by)
  await nextTick()
  document.querySelector<HTMLElement>(`[data-drag-handle="${key}"]`)?.focus()
}
</script>

<template>
  <FieldGroup :title="t('front-of-house.checklists.items-legend')">
    <SortableList
      :label="t('front-of-house.checklists.items-legend')"
      @reorder="m => move(m.from, m.to)"
    >
      <SortableRow
        v-for="(item, i) in items"
        :id="item.key"
        :key="item.key"
        :index="i"
        :name="t('front-of-house.checklists.item', { n: i + 1 })"
      >
        <template #leading>
          <IconButton
            :data-drag-handle="item.key"
            icon="i-lucide-grip-vertical"
            size="sm"
            class="cursor-grab touch-none"
            :label="t('front-of-house.checklists.order-handle', { n: i + 1 })"
            aria-describedby="fh-checklist-order-help"
            @keydown="onHandleKey($event, item.key)"
          />
        </template>
        <IconButton
          icon="i-lucide-arrow-up"
          color="neutral"
          variant="ghost"
          :label="t('front-of-house.checklists.move-up', { n: i + 1 })"
          :disabled="i === 0"
          @click="move(i, i - 1)"
        />
        <IconButton
          icon="i-lucide-arrow-down"
          color="neutral"
          variant="ghost"
          :label="t('front-of-house.checklists.move-down', { n: i + 1 })"
          :disabled="i === items.length - 1"
          @click="move(i, i + 1)"
        />
        <IconButton
          icon="i-lucide-trash-2"
          color="neutral"
          variant="ghost"
          :label="t('front-of-house.checklists.remove-item', { n: i + 1 })"
          @click="items.splice(i, 1)"
        />
        <template #below>
          <UInput
            v-model="item.label"
            maxlength="160"
            class="mb-3"
            :aria-label="t('front-of-house.checklists.item-words', { n: i + 1 })"
          />
          <div class="grid gap-3 sm:grid-cols-3">
            <UFormField :label="t('front-of-house.checklists.kind-label')">
              <USelect
                v-model="item.kind"
                :items="kinds"
                value-key="value"
              />
            </UFormField>
            <UFormField
              v-if="item.kind === 'reading'"
              :label="t('front-of-house.checklists.unit')"
            >
              <UInput
                v-model="item.unit"
                maxlength="20"
              />
            </UFormField>
            <UCheckbox
              v-model="item.required"
              :label="t('front-of-house.checklists.required')"
              class="self-end"
            />
          </div>
        </template>
      </SortableRow>
    </SortableList>
    <span
      id="fh-checklist-order-help"
      class="sr-only"
    >{{ t('front-of-house.checklists.order-keys') }}</span>
    <UButton
      icon="i-lucide-plus"
      color="neutral"
      variant="outline"
      :label="t('front-of-house.checklists.add-item')"
      @click="items.push(blankChecklistItem())"
    />
  </FieldGroup>
</template>
