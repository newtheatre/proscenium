<!-- A pack's checklist (GV-13): each line ticked by either holder, with who ticked it, and a line added
     to this pack only while it is not yet received. -->
<script setup lang="ts">
import type { PackItem } from '../../server/handover/detail'

const props = defineProps<{ items: PackItem[], canTick: boolean, canAdd: boolean, busy: boolean }>()
const emit = defineEmits<{ tick: [itemId: string, done: boolean], add: [text: string] }>()
const { t } = useT()
const { day } = useDates()
const form = reactive({ text: '' })
const done = computed(() => props.items.filter(i => i.doneAt).length)
function add() {
  const value = form.text.trim()
  if (!value) return
  emit('add', value)
  form.text = ''
}
</script>

<template>
  <PageSection
    :title="t('governance.handover-record.checklist')"
    :description="items.length ? t('governance.handover-record.checklist-count', { done, total: items.length }) : undefined"
  >
    <RecordList
      v-if="items.length"
      :label="t('governance.handover-record.checklist')"
      flush
    >
      <RecordListItem
        v-for="item in items"
        :key="item.id"
        :name="item.text"
        :description="item.doneAt ? t('governance.handover-record.ticked-by', { name: item.doneBy ?? '', when: day(item.doneAt) }) : undefined"
        :muted="!!item.doneAt"
      >
        <template #leading>
          <UCheckbox
            :model-value="!!item.doneAt"
            :disabled="!canTick || busy"
            :aria-label="item.text"
            @update:model-value="value => emit('tick', item.id, !!value)"
          />
        </template>
      </RecordListItem>
    </RecordList>
    <p
      v-else
      class="text-muted"
    >
      {{ t('governance.handover-record.no-items') }}
    </p>
    <template
      v-if="canAdd"
      #footer
    >
      <UForm
        class="flex gap-2"
        :state="form"
        :validate="() => needs({ text: form.text.trim() })"
        novalidate
        @submit="add"
      >
        <UFormField
          name="text"
          class="min-w-0 flex-1"
        >
          <UInput
            v-model="form.text"
            :aria-label="t('governance.handover-record.new-item')"
            :placeholder="t('governance.handover-record.new-item')"
            :maxlength="200"
          />
        </UFormField>
        <UButton
          type="submit"
          color="neutral"
          variant="outline"
          icon="i-lucide-plus"
          :label="t('governance.handover-record.add-item')"
          :loading="busy"
        />
      </UForm>
    </template>
  </PageSection>
</template>
