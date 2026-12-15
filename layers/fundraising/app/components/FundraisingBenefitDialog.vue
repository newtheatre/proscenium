<!-- A benefit the sponsorship owes, new or changed (FR-31): what kind, how many, a word on it and the
     day it is due by. -->
<script setup lang="ts">
import type { Benefit } from '../composables/useSponsorshipText'

/** undefined: closed; null: a new benefit. */
const props = defineProps<{ sponsorshipId: string, benefit: Benefit | null | undefined }>()
const emit = defineEmits<{ close: [], saved: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const toast = useToast()
const formEl = useFormRef('formEl')
const { options, load } = await useSponsorshipOptions()
const form = reactive({ kindTermId: undefined as string | undefined, detail: '', quantity: 1 as number | null, dueOn: '' })
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const open = computed({ get: () => props.benefit !== undefined, set: (v) => { if (!v) emit('close') } })
const kindItems = computed(() => (options.value?.benefitKinds ?? []).map(k => ({ value: k.id, label: k.label })))
let idempotency = ''
watch(() => props.benefit, (b) => {
  if (b === undefined) return
  load()
  Object.assign(form, b ? { kindTermId: b.kindTermId, detail: b.detail ?? '', quantity: b.quantity, dueOn: b.dueOn ?? '' } : { kindTermId: undefined, detail: '', quantity: 1, dueOn: '' })
  refusal.value = null
  idempotency = crypto.randomUUID()
})

async function save() {
  refusal.value = null
  const body = { kindTermId: form.kindTermId, detail: form.detail.trim() || null, quantity: form.quantity ?? 1, dueOn: form.dueOn || null }
  const base = `/api/fundraising/sponsorships/${props.sponsorshipId}/benefits`
  try {
    if (props.benefit) await $api(`${base}/${props.benefit.id}` as string, { method: 'PATCH', body })
    else await $api(base as string, { method: 'POST', headers: { 'idempotency-key': idempotency }, body })
    toast.add({ title: t('fundraising.benefit.saved'), color: 'success' })
    emit('saved')
    emit('close')
  }
  catch (e) {
    refusal.value = toRefusal(e)
    formEl.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t(benefit ? 'fundraising.benefit.edit' : 'fundraising.benefit.new')"
  >
    <template #body>
      <UForm
        id="fundraising-benefit"
        ref="formEl"
        :state="form"
        :validate="() => needs({ kindTermId: form.kindTermId, quantity: form.quantity })"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="kindTermId"
          :label="t('fundraising.benefit.kind')"
          required
        >
          <USelect
            v-model="form.kindTermId"
            :items="kindItems"
          />
        </UFormField>
        <UFormField
          name="detail"
          :label="t('fundraising.benefit.detail')"
          :help="t('fundraising.benefit.detail-help')"
        >
          <UInput
            v-model="form.detail"
            maxlength="200"
          />
        </UFormField>
        <UFormField
          name="quantity"
          :label="t('fundraising.benefit.quantity')"
          required
        >
          <FieldNumber
            v-model="form.quantity"
            :min="1"
          />
        </UFormField>
        <UFormField
          name="dueOn"
          :label="t('fundraising.benefit.due-on')"
        >
          <FieldDate v-model="form.dueOn" />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="fundraising-benefit"
        :loading="formEl?.loading"
        :label="t('fundraising.benefit.save')"
      />
    </template>
  </UModal>
</template>
