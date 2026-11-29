<!-- The two later steps of a collection for another charity: the second counter's own count, which
     must match the first (SD3), and the day the money was handed over, which fixes it (SD8). -->
<script setup lang="ts">
interface Stepping { collection: { id: string, beneficiaryName: string, collectedOn: string }, step: 'check' | 'hand-over' }
const props = defineProps<{ stepping: Stepping | null }>()
const emit = defineEmits<{ close: [], saved: [] }>()
const { t, $api, toRefusal, fieldErrors, toast, formEl, today } = useFundraisingForm()
const form = reactive({ countedMinor: null as number | null, handedOverOn: '' })
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const open = computed({ get: () => !!props.stepping, set: (v) => { if (!v) emit('close') } })
const step = computed(() => props.stepping?.step ?? 'check')
watch(() => props.stepping, (s) => {
  if (!s) return
  Object.assign(form, { countedMinor: null, handedOverOn: today() })
  refusal.value = null
})
const validate = () => step.value === 'check' ? needs({ countedMinor: form.countedMinor }) : needs({ handedOverOn: form.handedOverOn })

async function save() {
  if (!props.stepping) return
  refusal.value = null
  const body = step.value === 'check' ? { countedMinor: form.countedMinor } : { handedOverOn: form.handedOverOn }
  try {
    await $api(`/api/fundraising/collections/${props.stepping.collection.id}/${step.value}` as string, { method: 'POST', body })
    toast.add({ title: t(`fundraising.collection.done.${step.value}`), color: 'success' })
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
    :title="t(`fundraising.collection.step.${step}`)"
    :description="t(`fundraising.collection.step-help.${step}`, { name: stepping?.collection.beneficiaryName ?? '' })"
  >
    <template #body>
      <UForm
        id="fundraising-collection-step"
        ref="formEl"
        :state="form"
        :validate="validate"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          v-if="step === 'check'"
          name="countedMinor"
          :label="t('fundraising.collection.your-count')"
          required
        >
          <FieldMoney
            v-model="form.countedMinor"
            :min="1"
          />
        </UFormField>
        <UFormField
          v-else
          name="handedOverOn"
          :label="t('fundraising.collection.handed-over')"
          required
        >
          <FieldDate
            v-model="form.handedOverOn"
            :min="stepping?.collection.collectedOn"
            :max="today()"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="fundraising-collection-step"
        :loading="formEl?.loading"
        :label="t(`fundraising.collection.step.${step}`)"
      />
    </template>
  </UModal>
</template>
