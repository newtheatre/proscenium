<!-- Record one result for one kind (N2, N5, N6), or correct one by recording what it should have been
     (N9). A contractor's result names the firm; a fail says what failed, for the fault it opens. The
     certificate is asked for as the kind's rule says. -->
<script setup lang="ts">
import type { Certificate } from '../../shared/inspections'
import type { ResultDraft } from '../composables/useInspectionRecord'

const props = defineProps<{ kind: string, kindId: string, today: string, contractorAllowed: boolean, certificate: Certificate, supersedesId?: string | null, busy?: boolean }>()
const emit = defineEmits<{ save: [draft: ResultDraft, certificate: File | null] }>()
const open = defineModel<boolean>('open', { default: false })
const { t } = useT()
const state = reactive({ doneOn: props.today as string | null, result: 'pass' as ResultDraft['result'], readings: '', contractor: '', fault: '', file: null as File | null })
watch(open, (now) => {
  if (now) Object.assign(state, { doneOn: props.today, result: 'pass', readings: '', contractor: '', fault: '', file: null })
})
const results = computed(() => [{ value: 'pass', label: t('inventory.inspection.result.pass') }, { value: 'fail', label: t('inventory.inspection.result.fail') }])

function validate() {
  if (!state.doneOn) return [{ name: 'doneOn', message: t('inventory.inspection.date-needed') }]
  if (state.doneOn > props.today) return [{ name: 'doneOn', message: t('inventory.inspection.date-future') }]
  if (props.certificate === 'required' && !state.file) return [{ name: 'file', message: t('inventory.inspection.certificate-needed') }]
  return []
}
const submit = () => emit('save', {
  kindId: props.kindId, doneOn: state.doneOn!, result: state.result, readings: state.readings, contractor: state.contractor,
  fault: state.result === 'fail' ? state.fault : null, supersedesId: props.supersedesId ?? null,
}, props.certificate === 'none' ? null : state.file)
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t(supersedesId ? 'inventory.inspection.correct-title' : 'inventory.inspection.record-title', { kind })"
  >
    <template #body>
      <UForm
        id="inventory-inspection"
        class="space-y-4"
        :state="state"
        :validate="validate"
        novalidate
        @submit="submit"
      >
        <URadioGroup
          v-model="state.result"
          :items="results"
          orientation="horizontal"
          variant="table"
          :legend="t('inventory.inspection.result.label')"
        />
        <UFormField
          name="doneOn"
          :label="t('inventory.inspection.done-on')"
        >
          <FieldDate
            v-model="state.doneOn"
            :max="today"
          />
        </UFormField>
        <UFormField
          name="readings"
          :label="t('inventory.inspection.readings')"
          :help="t('inventory.inspection.readings-help')"
        >
          <UInput
            v-model="state.readings"
            maxlength="500"
          />
        </UFormField>
        <UFormField
          v-if="contractorAllowed"
          name="contractor"
          :label="t('inventory.inspection.contractor')"
          :help="t('inventory.inspection.contractor-help')"
        >
          <UInput
            v-model="state.contractor"
            maxlength="120"
          />
        </UFormField>
        <UFormField
          v-if="certificate !== 'none'"
          name="file"
          :label="t('inventory.inspection.certificate')"
          :help="t('inventory.inspection.certificate-help')"
          :required="certificate === 'required'"
        >
          <UFileUpload
            v-model="state.file"
            accept="application/pdf,image/png,image/jpeg,image/webp"
            :label="t('inventory.inspection.certificate-drop')"
            layout="list"
          />
        </UFormField>
        <UFormField
          v-if="state.result === 'fail'"
          name="fault"
          :label="t('inventory.inspection.fault')"
          :help="t('inventory.inspection.fault-help')"
        >
          <UTextarea
            v-model="state.fault"
            maxlength="2000"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="inventory-inspection"
        :loading="busy"
        :label="t('inventory.inspection.save')"
      />
    </template>
  </UModal>
</template>
