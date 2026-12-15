<!-- A report the funder asked for, added to an award with its kind and day; or one marked sent, with
     the day and what went, or waived, with the funder's reason (GR6). -->
<script setup lang="ts">
import type { Grant, GrantReport } from '../composables/useGrantText'

const props = defineProps<{ grant: Grant, adding: boolean, settling: { report: GrantReport, step: 'send' | 'waive' } | null }>()
const emit = defineEmits<{ close: [], saved: [] }>()
const { t, $api, toRefusal, fieldErrors, toast, formEl, today } = useFundraisingForm()
const text = useGrantText()
const KINDS = ['interim', 'final', 'financial', 'other'] as const
const form = reactive({ kind: 'final' as GrantReport['kind'], dueOn: '', sentOn: '', note: '' })
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const step = computed(() => props.settling?.step ?? 'add')
const open = computed({ get: () => props.adding || !!props.settling, set: (v) => { if (!v) emit('close') } })
const kindItems = computed(() => KINDS.map(value => ({ value, label: text.kind({ kind: value }) })))
let idempotency = ''
watch(open, (now) => {
  if (!now) return
  Object.assign(form, { kind: 'final', dueOn: '', sentOn: today(), note: '' })
  refusal.value = null
  idempotency = crypto.randomUUID()
})
const validate = () => step.value === 'add' ? needs({ dueOn: form.dueOn }) : step.value === 'send' ? needs({ sentOn: form.sentOn }) : needs({ note: form.note })
const base = computed(() => `/api/fundraising/grants/${props.grant.id}/reports`)

async function save() {
  refusal.value = null
  try {
    if (step.value === 'add') await $api(base.value as string, { method: 'POST', headers: { 'idempotency-key': idempotency }, body: { kind: form.kind, dueOn: form.dueOn } })
    else await $api(`${base.value}/${props.settling!.report.id}` as string, { method: 'PATCH', body: step.value === 'send' ? { step: 'send', sentOn: form.sentOn, note: form.note.trim() || null } : { step: 'waive', note: form.note.trim() } })
    toast.add({ title: t(`fundraising.grant.report-done.${step.value}`), color: 'success' })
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
    :title="t(`fundraising.grant.report-step.${step}`)"
  >
    <template #body>
      <UForm
        id="fundraising-grant-report"
        ref="formEl"
        :state="form"
        :validate="validate"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <template v-if="step === 'add'">
          <UFormField
            name="kind"
            :label="t('fundraising.grant.report-kind')"
            required
          >
            <USelect
              v-model="form.kind"
              :items="kindItems"
            />
          </UFormField>
          <UFormField
            name="dueOn"
            :label="t('fundraising.grant.report-due')"
            required
          >
            <FieldDate v-model="form.dueOn" />
          </UFormField>
        </template>
        <UFormField
          v-if="step === 'send'"
          name="sentOn"
          :label="t('fundraising.grant.report-sent')"
          required
        >
          <FieldDate
            v-model="form.sentOn"
            :max="today()"
          />
        </UFormField>
        <UFormField
          v-if="step !== 'add'"
          name="note"
          :label="t(step === 'send' ? 'fundraising.grant.report-what' : 'fundraising.grant.report-why')"
          :required="step === 'waive'"
        >
          <UTextarea
            v-model="form.note"
            :rows="2"
            maxlength="500"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="fundraising-grant-report"
        :loading="formEl?.loading"
        :label="t(`fundraising.grant.report-step.${step}`)"
      />
    </template>
  </UModal>
</template>
