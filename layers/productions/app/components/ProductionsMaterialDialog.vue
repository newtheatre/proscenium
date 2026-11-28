<!-- Adding or changing a hired script or score (PD-25). -->
<script setup lang="ts">
import type { MaterialRow } from '../../shared/rights'

const props = defineProps<{ base: string, material: MaterialRow | null, currency: string }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const toast = useToast()
const form = reactive({ description: '', quantity: 1, receivedOn: '', dueBackOn: '', returnedOn: '', depositMinor: null as number | null })
const { formEl, refusal, submit } = useDialogForm(open, () => {
  const m = props.material
  Object.assign(form, { description: m?.description ?? '', quantity: m?.quantity ?? 1, receivedOn: m?.receivedOn ?? '', dueBackOn: m?.dueBackOn ?? '', returnedOn: m?.returnedOn ?? '', depositMinor: m?.depositMinor ?? null })
})

const save = () => submit(async (key) => {
  const body = { description: form.description.trim(), quantity: form.quantity, receivedOn: form.receivedOn || null, dueBackOn: form.dueBackOn || null, returnedOn: form.returnedOn || null, depositMinor: form.depositMinor }
  if (props.material) await $api(`${props.base}/${props.material.id}`, { method: 'PATCH', body })
  else await $api(props.base, { method: 'POST', headers: { 'idempotency-key': key }, body })
  toast.add({ title: t('productions.materials.saved', { name: body.description }), color: 'success' })
  emit('saved')
})
</script>

<template>
  <UModal
    v-model:open="open"
    :title="material ? t('productions.materials.edit', { name: material.description }) : t('productions.materials.new')"
  >
    <template #body>
      <UForm
        id="productions-material"
        ref="formEl"
        :state="form"
        :validate="() => needs({ description: form.description.trim() })"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="description"
          :label="t('productions.materials.description')"
          :help="t('productions.materials.description-help')"
          required
        >
          <UInput
            v-model="form.description"
            maxlength="120"
          />
        </UFormField>
        <UFormField
          name="quantity"
          :label="t('productions.materials.how-many')"
        >
          <FieldNumber
            v-model="form.quantity"
            :min="1"
          />
        </UFormField>
        <div class="grid gap-4 sm:grid-cols-3">
          <UFormField
            name="receivedOn"
            :label="t('productions.materials.received')"
          >
            <FieldDate v-model="form.receivedOn" />
          </UFormField>
          <UFormField
            name="dueBackOn"
            :label="t('productions.materials.due')"
          >
            <FieldDate v-model="form.dueBackOn" />
          </UFormField>
          <UFormField
            name="returnedOn"
            :label="t('productions.materials.returned-label')"
          >
            <FieldDate v-model="form.returnedOn" />
          </UFormField>
        </div>
        <UFormField
          name="depositMinor"
          :label="t('productions.materials.deposit-label')"
        >
          <FieldMoney
            v-model="form.depositMinor"
            :currency="currency"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="productions-material"
        :label="t('productions.materials.save')"
        :loading="formEl?.loading"
      />
    </template>
  </UModal>
</template>
