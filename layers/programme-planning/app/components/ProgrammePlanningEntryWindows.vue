<!-- Screen 6, rule W6: when an entry can play, cannot, and would rather. The board warns outside every
     "can" or inside a "cannot", and ticks a "prefer" it meets. -->
<script setup lang="ts">
import type { EntryDetail, WindowKind } from '../../shared/entry'
import { WINDOW_KINDS } from '../../shared/plans'

const props = defineProps<{ windows: EntryDetail['windows'], manage: boolean }>()
const emit = defineEmits<{ add: [window: { kind: WindowKind, startsAt: number, endsAt: number }], remove: [id: string] }>()
const { t } = useT()
const { range } = useDates()
const draft = ref({ kind: 'can' as WindowKind, startsAt: null as number | null, endsAt: null as number | null })
const kinds = computed(() => WINDOW_KINDS.map(value => ({ value, label: t(`programme-planning.entry-page.window-kind.${value}`) })))
// Add stays pressable: pressed too soon, it says beside each field what is missing.
function check() {
  const { startsAt, endsAt } = draft.value
  const missing = needs({ startsAt, endsAt })
  if (missing.length || endsAt! > startsAt!) return missing
  return [{ name: 'endsAt', message: t('programme-planning.entry-page.window-ends-after') }]
}
function add() {
  emit('add', { kind: draft.value.kind, startsAt: draft.value.startsAt!, endsAt: draft.value.endsAt! })
  draft.value = { kind: draft.value.kind, startsAt: null, endsAt: null }
}
const describe = (w: EntryDetail['windows'][number]) => range(w.startsAt, w.endsAt, 'dateTime')
const actions = (id: string) => props.manage ? [{ label: t('programme-planning.entry-page.window-remove'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => emit('remove', id) }] : []
</script>

<template>
  <PageSection
    :title="t('programme-planning.entry-page.windows')"
    :description="t('programme-planning.entry-page.windows-help')"
  >
    <EmptyState
      v-if="!windows.length"
      :title="t('programme-planning.entry-page.no-windows')"
      icon="i-lucide-calendar-clock"
    />
    <RecordList
      v-else
      :label="t('programme-planning.entry-page.windows')"
      flush
    >
      <RecordListItem
        v-for="w in windows"
        :key="w.id"
        :name="t(`programme-planning.entry-page.window-kind.${w.kind}`)"
        :description="describe(w)"
      >
        <RowActions
          v-if="manage"
          :items="actions(w.id)"
          :label="t('programme-planning.entry-page.window-actions-for', { kind: t(`programme-planning.entry-page.window-kind.${w.kind}`), when: describe(w) })"
        />
      </RecordListItem>
    </RecordList>
    <template
      v-if="manage"
      #footer
    >
      <UForm
        :state="draft"
        :validate="check"
        class="grid w-full gap-3 sm:grid-cols-[10rem_1fr_1fr_auto] sm:items-start"
        novalidate
        @submit="add"
      >
        <UFormField
          name="kind"
          :label="t('programme-planning.entry-page.window-kind.label')"
        >
          <USelect
            v-model="draft.kind"
            :items="kinds"
          />
        </UFormField>
        <UFormField
          name="startsAt"
          :label="t('programme-planning.entry-page.window-from')"
        >
          <FieldDateTime v-model="draft.startsAt" />
        </UFormField>
        <UFormField
          name="endsAt"
          :label="t('programme-planning.entry-page.window-to')"
        >
          <FieldDateTime v-model="draft.endsAt" />
        </UFormField>
        <UButton
          type="submit"
          color="neutral"
          variant="outline"
          icon="i-lucide-plus"
          :label="t('programme-planning.entry-page.window-add')"
          class="sm:mt-6"
        />
      </UForm>
    </template>
  </PageSection>
</template>
