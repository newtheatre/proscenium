<!-- Hired scripts and scores (S4, PD-25): how many, when they came, when they go back, and any deposit. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { LicenceRow, MaterialRow } from '../../shared/rights'

const props = defineProps<{ productionId: string, licence: LicenceRow, canManage: boolean, today: string }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useT()
const { day } = useDates()
const { money } = useMoneyText()
const send = useLicenceChange(() => emit('changed'))
const editing = ref<MaterialRow | null>(null)
const dialog = ref(false)
const base = computed(() => `/api/productions/${encodeURIComponent(props.productionId)}/licences/${props.licence.id}/materials`)
const describe = (m: MaterialRow) => [
  t('productions.materials.quantity', { count: m.quantity }),
  m.returnedOn ? t('productions.materials.returned-on', { date: day(m.returnedOn) }) : m.dueBackOn ? t(m.dueBackOn < props.today ? 'productions.materials.overdue' : 'productions.materials.due-back', { date: day(m.dueBackOn) }) : null,
  m.depositMinor != null ? t('productions.materials.deposit', { amount: money(m.depositMinor, props.licence.currency) }) : null,
].filter(Boolean).join(' · ')
function edit(m: MaterialRow | null) {
  editing.value = m
  dialog.value = true
}
const { confirm } = useConfirm()
async function remove(m: MaterialRow) {
  if (!await confirm({ verb: t('productions.materials.remove'), thing: t('productions.materials.the-item', { name: m.description }), consequence: t('productions.materials.remove-consequence'), button: t('productions.materials.remove-button') })) return
  await send(`${base.value}/${m.id}`, { method: 'DELETE' }, t('productions.materials.removed', { name: m.description }))
}
const actions = (m: MaterialRow): DropdownMenuItem[] => [
  { label: t('productions.materials.edit-short'), icon: 'i-lucide-pencil', onSelect: () => edit(m) },
  ...(m.returnedOn ? [] : [{ label: t('productions.materials.mark-returned'), icon: 'i-lucide-undo-2', onSelect: () => send(`${base.value}/${m.id}`, { method: 'PATCH', body: { returnedOn: props.today }, undo: { returnedOn: null } }, t('productions.materials.returned', { name: m.description })) }]),
  { label: t('productions.materials.remove'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => remove(m) },
]
</script>

<template>
  <div class="space-y-2">
    <div class="flex items-center justify-between gap-2">
      <p class="text-sm font-medium text-highlighted">
        {{ t('productions.materials.title') }}
      </p>
      <UButton
        v-if="canManage"
        size="sm"
        variant="ghost"
        icon="i-lucide-plus"
        :label="t('productions.materials.new')"
        @click="edit(null)"
      />
    </div>
    <p
      v-if="!licence.materials.length"
      class="text-sm text-muted"
    >
      {{ t('productions.materials.none') }}
    </p>
    <RecordList
      v-else
      :label="t('productions.materials.title')"
    >
      <RecordListItem
        v-for="m in licence.materials"
        :key="m.id"
        icon="i-lucide-book-open"
        :name="m.description"
        :description="describe(m)"
        :muted="!!m.returnedOn"
      >
        <RowActions
          v-if="canManage"
          :items="actions(m)"
          :label="t('core.list.actions-for', { row: m.description })"
        />
      </RecordListItem>
    </RecordList>
    <ProductionsMaterialDialog
      v-model:open="dialog"
      :base="base"
      :material="editing"
      :currency="licence.currency"
      @saved="emit('changed')"
    />
  </div>
</template>
