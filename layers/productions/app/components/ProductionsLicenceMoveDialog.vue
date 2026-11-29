<!-- One step of a licence's life (part 3): the date it was applied for or decided, or why none is needed. -->
<script setup lang="ts">
import { NOT_NEEDED_REASONS } from '../../shared/rights'
import type { LicenceMove, LicenceRow } from '../../shared/rights'

const props = defineProps<{ productionId: string, licence: LicenceRow | null, move: LicenceMove, today: string }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [message: string] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const form = reactive({ on: '', feeDueOn: '', reason: undefined as typeof NOT_NEEDED_REASONS[number] | undefined })
const { formEl, refusal, submit } = useDialogSave(open, () => Object.assign(form, { on: props.today, feeDueOn: '', reason: undefined }))
const flatFee = computed(() => props.move === 'grant' && props.licence?.feeBasis === 'flat')
const dated = computed(() => props.move === 'apply' || props.move === 'grant' || props.move === 'refuse')
const reasons = computed(() => NOT_NEEDED_REASONS.map(value => ({ value, label: t(`productions.licences.reasons.${value}`) })))
const required = () => needs(dated.value ? { on: form.on } : props.move === 'not-needed' ? { reason: form.reason } : {})

const save = () => submit(async (key) => {
  const body = { to: props.move, ...(dated.value ? { on: form.on } : {}), ...(props.move === 'not-needed' ? { reason: form.reason } : {}), ...(flatFee.value && form.feeDueOn ? { feeDueOn: form.feeDueOn } : {}) }
  await $api(`/api/productions/${encodeURIComponent(props.productionId)}/licences/${props.licence!.id}/move` as string, { method: 'POST', headers: { 'idempotency-key': key }, body })
  emit('saved', t(`productions.licences.moved.${props.move}`, { title: props.licence!.workTitle }))
})
</script>

<template>
  <UModal
    v-model:open="open"
    :title="licence ? t(`productions.licences.move-title.${move}`, { title: licence.workTitle }) : ''"
  >
    <template #body>
      <UForm
        id="productions-licence-move"
        ref="formEl"
        :state="form"
        :validate="required"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <p
          v-if="move === 'withdraw'"
          class="text-sm text-muted"
        >
          {{ t('productions.licences.withdraw-help') }}
        </p>
        <UFormField
          v-if="dated"
          name="on"
          :label="t(`productions.licences.move-date.${move}`)"
          required
        >
          <FieldDate
            v-model="form.on"
            :max="today"
          />
        </UFormField>
        <UFormField
          v-if="flatFee"
          name="feeDueOn"
          :label="t('productions.licences.fee-due-on')"
          :help="t('productions.licences.fee-due-on-help')"
        >
          <FieldDate v-model="form.feeDueOn" />
        </UFormField>
        <UFormField
          v-if="move === 'not-needed'"
          name="reason"
          :label="t('productions.licences.reason')"
          required
        >
          <USelect
            v-model="form.reason"
            :items="reasons"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="productions-licence-move"
        :color="move === 'withdraw' ? 'error' : undefined"
        :label="t(`productions.licences.move.${move}`)"
        :loading="formEl?.loading"
      />
    </template>
  </UModal>
</template>
