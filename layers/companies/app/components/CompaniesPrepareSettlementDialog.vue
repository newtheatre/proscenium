<!-- Working out a settlement (CO-30, CO-31, rules S1 to S4): the ledger as it stood at a time, the
     accepted terms applied to it, any adjustments with a label, and what to keep from a deposit held (M3).
     Correcting an approved version (S10) needs a reason. A new version replaces the last. -->
<script setup lang="ts">
const props = defineProps<{ engagementId: string, currency: string, replacing: number | null, correcting: boolean, keepUpTo: number, keptNow: number }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ prepared: [] }>()
const { t } = useT()
const { money } = useMoneyText()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const form = reactive({ statementAsOf: null as number | null, depositKeptMinor: null as number | null, correctionReason: '', adjustments: [] as { label: string, amountMinor: number | null, owedBy: 'to' | 'by' }[] })
const formRef = useTemplateRef<{ setErrors: (errors: { name: string, message: string }[]) => void }>('formEl')
const directions = computed(() => [{ value: 'to', label: t('companies.settlements.owed-to-company') }, { value: 'by', label: t('companies.settlements.owed-by-company') }])

watch(open, (now) => {
  if (!now) return
  refusal.value = null
  Object.assign(form, { statementAsOf: Date.now(), depositKeptMinor: props.keptNow || null, correctionReason: '', adjustments: [] })
})

const validate = () => [...(props.correcting ? needs({ correctionReason: form.correctionReason.trim() }) : []), ...form.adjustments.flatMap((a, i) => needs({ [`adjustments.${i}.label`]: a.label, [`adjustments.${i}.amountMinor`]: a.amountMinor }))]
async function submit() {
  refusal.value = null
  try {
    const adjustments = form.adjustments.map(a => ({ label: a.label, amountMinor: (a.owedBy === 'by' ? -1 : 1) * (a.amountMinor ?? 0) }))
    await $api(`/api/companies/engagements/${props.engagementId}/settlements` as string, { method: 'POST', body: { statementAsOf: form.statementAsOf ?? undefined, depositKeptMinor: form.depositKeptMinor ?? 0, correctionReason: props.correcting ? form.correctionReason.trim() : undefined, adjustments } })
    emit('prepared')
    open.value = false
  }
  catch (e) {
    refusal.value = toRefusal(e)
    formRef.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="correcting ? t('companies.settlements.correct-title', { version: replacing ?? '' }) : t('companies.settlements.prepare')"
    :description="correcting ? t('companies.settlements.correct-description') : replacing ? t('companies.settlements.prepare-replaces', { version: replacing }) : t('companies.settlements.prepare-description')"
  >
    <template #body>
      <UForm
        id="company-settlement"
        ref="formEl"
        :state="form"
        :validate="validate"
        class="space-y-4"
        novalidate
        @submit="submit"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          v-if="correcting"
          name="correctionReason"
          :label="t('companies.settlements.correct-reason')"
          :help="t('companies.settlements.correct-reason-help')"
          required
        >
          <UTextarea
            v-model="form.correctionReason"
            :rows="2"
            maxlength="500"
          />
        </UFormField>
        <UFormField
          name="statementAsOf"
          :label="t('companies.settlements.as-of')"
          :help="t('companies.settlements.as-of-help')"
        >
          <FieldDateTime
            v-model="form.statementAsOf"
            :max="Date.now()"
          />
        </UFormField>
        <UFormField
          v-if="keepUpTo"
          name="depositKeptMinor"
          :label="t('companies.settlements.keep-deposit')"
          :help="t('companies.settlements.keep-deposit-help', { held: money(keepUpTo, currency) })"
        >
          <FieldMoney
            v-model="form.depositKeptMinor"
            :currency="currency"
            :min="0"
            :max="keepUpTo"
          />
        </UFormField>
        <FieldGroup :title="t('companies.settlements.adjustments')">
          <div
            v-for="(a, i) in form.adjustments"
            :key="i"
            class="grid gap-2 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end"
          >
            <UFormField
              :name="`adjustments.${i}.label`"
              :label="t('companies.settlements.adjustment-label')"
              required
            >
              <UInput
                v-model="a.label"
                maxlength="120"
              />
            </UFormField>
            <UFormField
              :name="`adjustments.${i}.amountMinor`"
              :label="t('companies.settlements.amount')"
              required
            >
              <FieldMoney
                v-model="a.amountMinor"
                :currency="currency"
                :min="1"
              />
            </UFormField>
            <USelect
              v-model="a.owedBy"
              :items="directions"
              :aria-label="t('companies.settlements.direction')"
            />
            <IconButton
              icon="i-lucide-trash-2"
              :label="t('companies.schedule.remove')"
              @click="form.adjustments.splice(i, 1)"
            />
          </div>
          <UButton
            :label="t('companies.settlements.add-adjustment')"
            icon="i-lucide-plus"
            color="neutral"
            variant="outline"
            @click="form.adjustments.push({ label: '', amountMinor: null, owedBy: 'to' })"
          />
        </FieldGroup>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="company-settlement"
        :label="t('companies.settlements.prepare-button')"
      />
    </template>
  </UModal>
</template>
