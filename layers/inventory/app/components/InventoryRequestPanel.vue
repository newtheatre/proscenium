<!-- Request kit (S13, INV-20) as a side panel over Borrow kit: the dates, what it is for and the basket.
     A mixed basket goes as one request per department, said before sending (L2). -->
<script setup lang="ts">
const open = defineModel<boolean>('open', { default: false })
const { t } = useT()
const { dates, purpose, refusal, validate, shown, removeAll, departments, send } = useKitRequest()
const requestForm = useFormRef('requestForm')
async function submit() {
  if (await send()) open.value = false
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="t('inventory.borrow.request-title')"
    :description="t('inventory.borrow.request-help')"
  >
    <template #body>
      <EmptyState
        v-if="!shown.length"
        icon="i-lucide-shopping-basket"
        :title="t('inventory.borrow.empty')"
      />
      <UForm
        v-else
        id="inventory-request"
        ref="requestForm"
        class="space-y-4"
        :state="{ dates, purpose }"
        :validate="validate"
        novalidate
        @submit="submit"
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
      </UForm>
    </template>
    <template
      v-if="shown.length"
      #footer
    >
      <UButton
        type="submit"
        form="inventory-request"
        :loading="requestForm?.loading"
        :label="t('inventory.borrow.send', { count: departments.length })"
      />
    </template>
  </USlideover>
</template>
