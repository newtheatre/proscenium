<!-- Moving an application on where the step needs more (part 3): what was asked and when it went,
     the award, the decline, a withdrawal with its reason, or closing an award. -->
<script setup lang="ts">
import type { Grant } from '../composables/useGrantText'

export type GrantDialogStep = 'submit' | 'award' | 'decline' | 'withdraw' | 'close'
const props = defineProps<{ grant: Grant, step: GrantDialogStep | null }>()
const emit = defineEmits<{ close: [], saved: [] }>()
const { t, $api, toRefusal, fieldErrors, toast, formEl, today } = useFundraisingForm()
const { money } = useMoneyText()
const form = reactive({ amountMinor: null as number | null, on: '', conditions: '', reason: '', funderTold: false })
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const open = computed({ get: () => !!props.step, set: (v) => { if (!v) emit('close') } })
const short = computed(() => props.grant.receivedMinor < (props.grant.awardedMinor ?? 0))
watch(() => props.step, (s) => {
  if (!s) return
  Object.assign(form, { amountMinor: s === 'award' ? props.grant.askedMinor : null, on: today(), conditions: '', reason: '', funderTold: false })
  refusal.value = null
})

function validate() {
  if (props.step === 'submit') return needs({ amountMinor: form.amountMinor, on: form.on })
  if (props.step === 'award') return needs({ amountMinor: form.amountMinor, on: form.on, conditions: form.conditions })
  if (props.step === 'decline') return needs({ on: form.on })
  if (props.step === 'withdraw') return needs({ reason: form.reason })
  return short.value ? needs({ reason: form.reason }) : []
}
const BODIES: Record<GrantDialogStep, () => Record<string, unknown>> = {
  submit: () => ({ askedMinor: form.amountMinor, submittedOn: form.on }),
  award: () => ({ awardedMinor: form.amountMinor, decidedOn: form.on, conditions: form.conditions.trim() }),
  decline: () => ({ decidedOn: form.on }),
  withdraw: () => ({ reason: form.reason.trim(), funderTold: form.funderTold }),
  close: () => ({ reason: form.reason.trim() || null }),
}
const FIELDS: Record<string, string> = { askedMinor: 'amountMinor', awardedMinor: 'amountMinor', submittedOn: 'on', decidedOn: 'on' }

async function save() {
  if (!props.step) return
  refusal.value = null
  try {
    await $api(`/api/fundraising/grants/${props.grant.id}` as string, { method: 'PATCH', body: { step: props.step, ...BODIES[props.step]() } })
    toast.add({ title: t(`fundraising.grant.moved.${props.step}`), color: 'success' })
    emit('saved')
    emit('close')
  }
  catch (e) {
    refusal.value = toRefusal(e)
    formEl.value?.setErrors(fieldErrors(refusal.value).map(f => ({ ...f, name: FIELDS[f.name] ?? f.name })))
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="step ? t(`fundraising.grant.step.${step}`) : ''"
    :description="step === 'close' && short ? t('fundraising.grant.close-short', { received: money(grant.receivedMinor, grant.currency), awarded: money(grant.awardedMinor ?? 0, grant.currency) }) : undefined"
  >
    <template #body>
      <UForm
        id="fundraising-grant-step"
        ref="formEl"
        :state="form"
        :validate="validate"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          v-if="step === 'submit' || step === 'award'"
          name="amountMinor"
          :label="t(step === 'submit' ? 'fundraising.grant.asked-label' : 'fundraising.grant.awarded-label')"
          required
        >
          <FieldMoney
            v-model="form.amountMinor"
            :min="1"
          />
        </UFormField>
        <UFormField
          v-if="step === 'submit' || step === 'award' || step === 'decline'"
          name="on"
          :label="t(step === 'submit' ? 'fundraising.grant.submitted-on' : 'fundraising.grant.decided-on')"
          required
        >
          <FieldDate
            v-model="form.on"
            :min="step === 'submit' ? undefined : grant.submittedOn ?? undefined"
            :max="today()"
          />
        </UFormField>
        <UFormField
          v-if="step === 'award'"
          name="conditions"
          :label="t('fundraising.grant.conditions')"
          :help="t('fundraising.grant.conditions-help')"
          required
        >
          <UTextarea
            v-model="form.conditions"
            :rows="3"
            maxlength="2000"
          />
        </UFormField>
        <UFormField
          v-if="step === 'withdraw' || step === 'close'"
          name="reason"
          :label="t(step === 'withdraw' ? 'fundraising.grant.withdraw-reason' : 'fundraising.grant.close-reason')"
          :required="step === 'withdraw' || short"
        >
          <UTextarea
            v-model="form.reason"
            :rows="2"
            maxlength="500"
          />
        </UFormField>
        <UFormField
          v-if="step === 'withdraw' && grant.state === 'submitted'"
          name="funderTold"
        >
          <UCheckbox
            v-model="form.funderTold"
            :label="t('fundraising.grant.funder-told')"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="fundraising-grant-step"
        :loading="formEl?.loading"
        :color="step === 'withdraw' ? 'error' : undefined"
        :label="step ? t(`fundraising.grant.step.${step}`) : ''"
      />
    </template>
  </UModal>
</template>
