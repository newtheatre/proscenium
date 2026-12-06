<!-- Request kit (S13, INV-20): the dates, what it is for and the basket. A mixed basket goes as one
     request per department, said before sending (L2); each department decides its own. -->
<script setup lang="ts">
import type { BasketLine } from '../../../composables/useKitBasket'
import { rowKey } from '../../../utils/catalogue'

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const { dates, lines, remove, clear, departments } = useKitBasket()
const purpose = ref('')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const busy = ref(false)
const validate = () => needs({ dates: dates.value.end, purpose: purpose.value.trim() })
// Alike items chosen together read as one line with their tags, as the catalogue showed them.
const shown = computed(() => {
  const rows = new Map<string, { key: string, first: BasketLine, lines: BasketLine[] }>()
  for (const l of lines.value) {
    const key = rowKey(l.item)
    rows.set(key, { key, first: rows.get(key)?.first ?? l, lines: [...rows.get(key)?.lines ?? [], l] })
  }
  return [...rows.values()]
})
const removeAll = (row: { lines: BasketLine[] }) => { for (const l of row.lines) remove(l.item.id) }

async function send() {
  refusal.value = null
  busy.value = true
  try {
    const { loanIds } = await $api<{ loanIds: string[] }>('/api/inventory/requests', { method: 'POST', body: {
      startsOn: dates.value.start, dueBackOn: dates.value.end, purpose: purpose.value, lines: lines.value.map(l => ({ itemId: l.item.id, quantity: l.quantity })),
    } })
    clear()
    toast.add({ title: t('inventory.borrow.sent', { count: loanIds.length }), color: 'success' })
    await navigateTo('/members/kit/loans')
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <PageFrame
    :title="t('inventory.borrow.request-title')"
    :trail="[{ label: t('inventory.borrow.title'), to: '/members/kit' }]"
    width="reading"
  >
    <EmptyState
      v-if="!lines.length"
      icon="i-lucide-shopping-basket"
      :title="t('inventory.borrow.empty')"
    >
      <UButton
        to="/members/kit"
        :label="t('inventory.borrow.title')"
      />
    </EmptyState>
    <UForm
      v-else
      class="space-y-4"
      :state="{ dates, purpose }"
      :validate="validate"
      novalidate
      @submit="send"
    >
      <RefusalNotice :refusal="refusal" />
      <UFormField
        name="dates"
        :label="t('inventory.borrow.dates')"
        required
      >
        <FieldDateRange v-model="dates" />
      </UFormField>
      <UFormField
        name="purpose"
        :label="t('inventory.borrow.purpose')"
        :help="t('inventory.borrow.purpose-help')"
        required
      >
        <UTextarea
          v-model="purpose"
          maxlength="500"
          :rows="2"
        />
      </UFormField>
      <RecordList :label="t('inventory.loan.lines')">
        <RecordListItem
          v-for="row in shown"
          :key="row.key"
          icon="i-lucide-package"
          :name="row.lines.length > 1 ? t('inventory.borrow.several', { count: row.lines.length, name: row.first.item.name }) : row.first.item.name"
          :description="`${row.first.item.department} · ${row.lines.map(l => l.item.tag).join(', ')}`"
        >
          <FieldNumber
            v-if="row.first.item.tracking === 'counted'"
            v-model="row.first.quantity"
            :min="1"
            :aria-label="t('inventory.borrow.how-many', { name: row.first.item.name })"
          />
          <template #trailing>
            <IconButton
              icon="i-lucide-x"
              :label="t('inventory.borrow.remove-named', { name: row.first.item.name })"
              @click="removeAll(row)"
            />
          </template>
        </RecordListItem>
      </RecordList>
      <UAlert
        v-if="departments.length > 1"
        color="info"
        variant="subtle"
        :title="t('inventory.borrow.split', { count: departments.length, departments: departments.join(', ') })"
      />
      <UButton
        type="submit"
        :loading="busy"
        :label="t('inventory.borrow.send', { count: departments.length })"
      />
    </UForm>
  </PageFrame>
</template>
