<!-- Setting up or changing a company's complimentary tickets arrangement (part 13, CT2 and CT3): the
     reason every ask is given, the allowance per production, approval, the end date and a note. -->
<script setup lang="ts">
import type { CompArrangementView } from '../../shared/views'

const props = defineProps<{ company: { id: string, name: string }, view: CompArrangementView }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const toast = useToast()

const { data: reasons } = await useAPI<{ terms: { id: string, slug: string, label: string }[] }>('/api/core/vocabularies/box-office.comp-reason/terms', { key: 'companies:comp-reasons', default: () => ({ terms: [] }) })
const reasonItems = computed(() => (reasons.value?.terms ?? []).map(r => ({ value: r.id, label: r.label, slug: r.slug })))

const form = reactive({ reasonTermId: '', places: 2, needsApproval: false, endsOn: '' as string | null, note: '' })
const { formEl, refusal, submit: send } = useDialogSave(open, () => {
  const a = props.view.arrangement
  const press = reasonItems.value.find(r => r.slug === 'press')?.value ?? ''
  Object.assign(form, a?.live
    ? { reasonTermId: a.reasonTermId, places: a.places, needsApproval: a.needsApproval, endsOn: a.endsOn ?? '', note: a.note ?? '' }
    : { reasonTermId: a?.reasonTermId ?? press, places: props.view.defaults.places, needsApproval: false, endsOn: props.view.defaults.endsOn ?? '', note: a?.note ?? '' })
})
const changing = computed(() => !!props.view.arrangement?.live)

const submit = () => send(async () => {
  await $api(`/api/companies/${encodeURIComponent(props.company.id)}/comps` as string, { method: 'PUT', body: { ...form, endsOn: form.endsOn || null } })
  toast.add({ title: t('companies.comps.saved', { name: props.company.name }), color: 'success' })
  emit('saved')
})
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t(changing ? 'companies.comps.dialog.change' : 'companies.comps.dialog.set-up', { name: company.name })"
    :description="t('companies.comps.dialog.description')"
  >
    <template #body>
      <UForm
        id="company-comps"
        ref="formEl"
        :state="form"
        :validate="() => needs({ reasonTermId: form.reasonTermId })"
        class="space-y-4"
        novalidate
        @submit="submit"
      >
        <RefusalNotice :refusal="refusal" />
        <p
          v-if="!reasonItems.length"
          class="text-sm text-muted"
        >
          {{ t('companies.comps.no-reasons') }}
        </p>
        <UFormField
          name="reasonTermId"
          :label="t('companies.comps.field.reason')"
          :help="t('companies.comps.field.reason-help')"
          required
        >
          <USelect
            v-model="form.reasonTermId"
            :items="reasonItems"
          />
        </UFormField>
        <UFormField
          name="places"
          :label="t('companies.comps.field.places')"
          :help="t('companies.comps.field.places-help')"
          required
        >
          <FieldNumber
            v-model="form.places"
            :min="0"
            :max="50"
          />
        </UFormField>
        <UCheckbox
          v-model="form.needsApproval"
          name="needsApproval"
          :label="t('companies.comps.field.needs-approval')"
          :description="t('companies.comps.field.needs-approval-help')"
        />
        <UFormField
          name="endsOn"
          :label="t('companies.comps.field.ends-on')"
          :help="t('companies.comps.field.ends-on-help')"
        >
          <FieldDate v-model="form.endsOn" />
        </UFormField>
        <UFormField
          name="note"
          :label="t('companies.comps.field.note')"
          :help="t('companies.comps.field.note-help')"
        >
          <UTextarea
            v-model="form.note"
            :maxlength="600"
            :rows="3"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="company-comps"
        :label="t('companies.comps.save')"
      />
    </template>
  </UModal>
</template>
