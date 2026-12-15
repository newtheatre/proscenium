<!-- One choice group in Products' Choices section: how it is asked, and its options. A Mixer group
     lists the drinks that can be mixers; a hand-listed one can be put in order and its options changed. -->
<script setup lang="ts">
import type { ChoiceGroup, ChoiceOption } from '../composables/useBarChoices'

const props = defineProps<{
  group: ChoiceGroup
  description: string
  describeOption: (o: ChoiceOption) => string
  /** Whether an option's allergens may be checked here (not when its stock item answers for it). */
  checksLabel: (o: ChoiceOption) => boolean
  refresh: () => Promise<unknown>
}>()
const emit = defineEmits<{ 'edit': [], 'active': [active: boolean], 'edit-option': [option?: ChoiceOption], 'check': [option: ChoiceOption] }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const { offer } = useUndo()
const { options, moveOption, onReorder, onHandleKey } = useBarChoiceOrder(() => props.group, props.refresh)
async function retireOption(o: ChoiceOption) {
  try {
    await $api(`/api/bar/choice-options/${o.optionId}` as string, { method: 'PATCH', body: { active: false } })
    await props.refresh()
    offer(t('bar.screens.choices.option-retired', { name: o.label }), async () => {
      await $api(`/api/bar/choice-options/${o.optionId}` as string, { method: 'PATCH', body: { active: true } })
      await props.refresh()
    })
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, color: 'error' })
  }
}
</script>

<template>
  <PageSection
    :title="group.active ? group.name : t('bar.screens.products.retired-name', { name: group.name })"
    :description="description"
  >
    <template #actions>
      <UButton
        v-if="group.active && group.source === 'options'"
        color="neutral"
        variant="outline"
        icon="i-lucide-plus"
        :label="t('bar.screens.choices.add-option')"
        @click="emit('edit-option')"
      />
      <RowActions
        :label="t('bar.screens.choices.actions', { name: group.name })"
        :items="[
          { label: t('bar.screens.choices.edit'), icon: 'i-lucide-pencil', onSelect: () => emit('edit') },
          group.active
            ? { label: t('bar.screens.choices.retire'), icon: 'i-lucide-archive', onSelect: () => emit('active', false) }
            : { label: t('bar.screens.choices.restore'), icon: 'i-lucide-archive-restore', onSelect: () => emit('active', true) },
        ]"
      />
    </template>
    <p
      v-if="!group.options.length"
      class="text-sm text-muted"
    >
      {{ group.source === 'mixers' ? t('bar.screens.choices.no-mixers') : t('bar.screens.choices.no-options') }}
    </p>
    <RecordList
      v-else-if="group.source === 'mixers' || !group.active"
      flush
      :label="group.name"
    >
      <RecordListItem
        v-for="o in group.options"
        :key="o.key"
        :name="o.label"
        :description="describeOption(o)"
      />
    </RecordList>
    <SortableList
      v-else
      :label="group.name"
      @reorder="onReorder"
    >
      <SortableRow
        v-for="(o, i) in options"
        :id="o.key"
        :key="o.key"
        :index="i"
        :name="o.label"
        :description="describeOption(o)"
      >
        <template #leading>
          <IconButton
            :data-drag-handle="o.key"
            icon="i-lucide-grip-vertical"
            size="sm"
            class="cursor-grab touch-none"
            :label="t('bar.screens.choices.order-handle', { name: o.label })"
            aria-describedby="bar-choices-order-help"
            @keydown="onHandleKey($event, o)"
          />
        </template>
        <RowActions
          :label="t('bar.screens.choices.option-actions', { name: o.label })"
          :items="[
            { label: t('bar.screens.choices.edit-option'), icon: 'i-lucide-pencil', onSelect: () => emit('edit-option', o) },
            { label: t('bar.screens.choices.move-up'), icon: 'i-lucide-arrow-up', disabled: i === 0, onSelect: () => moveOption(i, i - 1) },
            { label: t('bar.screens.choices.move-down'), icon: 'i-lucide-arrow-down', disabled: i === options.length - 1, onSelect: () => moveOption(i, i + 1) },
            ...(checksLabel(o) ? [{ label: t('bar.screens.product.check-label'), icon: 'i-lucide-clipboard-check', onSelect: () => emit('check', o) }] : []),
            { label: t('bar.screens.choices.retire-option'), icon: 'i-lucide-archive', onSelect: () => retireOption(o) },
          ]"
        />
      </SortableRow>
    </SortableList>
  </PageSection>
</template>
