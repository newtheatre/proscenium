<!-- End a declaration (G8): the donor cancelled or no longer pays tax, from tomorrow or a later day, or
     it was entered in error and covers nothing. Gifts already given stay covered. `mine`: the donor's own Cancel (A2). -->
<script setup lang="ts">
const props = defineProps<{ declarationId: string, single: boolean, mine?: boolean }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ ended: [] }>()
const { t } = useT()
const { toLocal } = useDates()
const formEl = useFormRef('formEl')
const { refusal, fresh, post } = useDeclarationPost(formEl)
const tomorrow = () => toLocal(Date.now() + 86_400_000).slice(0, 10) // not-policy: the date part of tomorrow's local date
const form = reactive({ reason: 'donor-cancelled', endsOn: tomorrow() })
const reasons = computed(() => (props.single ? ['entered-in-error'] : ['donor-cancelled', 'not-a-taxpayer', 'entered-in-error']).map(value => ({ value, label: t(`fundraising.declaration.reasons.${value}`) })))
watch(open, (now) => {
  if (!now) return
  Object.assign(form, { reason: props.single ? 'entered-in-error' : 'donor-cancelled', endsOn: tomorrow() })
  fresh()
})

async function end() {
  const body = props.mine ? { endsOn: form.endsOn } : form.reason === 'entered-in-error' ? { reason: form.reason } : { reason: form.reason, endsOn: form.endsOn }
  const path = props.mine ? `/api/fundraising/mine/declarations/${props.declarationId}/cancel` : `/api/fundraising/declarations/${props.declarationId}/end`
  if (!await post(path, body, t(props.mine ? 'fundraising.mine.cancelled' : 'fundraising.declaration.ended'))) return
  open.value = false
  emit('ended')
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t(mine ? 'fundraising.mine.cancel' : 'fundraising.declaration.end')"
    :description="t(mine ? 'fundraising.mine.cancel-help' : 'fundraising.declaration.end-help')"
  >
    <template #body>
      <UForm
        id="fundraising-declaration-end"
        ref="formEl"
        :state="form"
        novalidate
        class="space-y-4"
        @submit="end"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          v-if="!mine"
          name="reason"
          :label="t('fundraising.declaration.reason')"
          required
        >
          <USelect
            v-model="form.reason"
            :items="reasons"
          />
        </UFormField>
        <UFormField
          v-if="form.reason !== 'entered-in-error'"
          name="endsOn"
          :label="t('fundraising.declaration.ends-on')"
          :help="t('fundraising.declaration.ends-on-help')"
          required
        >
          <FieldDate
            v-model="form.endsOn"
            :min="tomorrow()"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="fundraising-declaration-end"
        :loading="formEl?.loading"
        :label="t(mine ? 'fundraising.mine.cancel' : 'fundraising.declaration.end')"
      />
    </template>
  </UModal>
</template>
