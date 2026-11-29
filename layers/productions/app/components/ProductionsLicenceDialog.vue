<!-- Adding a licence, or changing one (S4, PD-21): the work, who licenses it, where it starts, and its terms. -->
<script setup lang="ts">
import { LICENCE_KINDS, NOT_NEEDED_REASONS } from '../../shared/rights'
import type { LicenceRow, RightsPage } from '../../shared/rights'
import { licenceBody, licenceForm } from '../utils/licenceForm'

const props = defineProps<{ productionId: string, licence: LicenceRow | null, page: RightsPage }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [message: string] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const form = ref(licenceForm(null))
const { formEl, refusal, submit } = useDialogSave(open, () => form.value = licenceForm(props.licence))
const kinds = computed(() => LICENCE_KINDS.map(value => ({ value, label: t(`productions.licences.kinds.${value}`) })))
const holders = computed(() => props.page.holders.map(h => ({ value: h.id, label: h.name })))
const starts = computed(() => [
  { value: 'to-apply', label: t('productions.licences.states.to-apply') },
  { value: 'not-needed', label: t('productions.licences.states.not-needed') },
  ...(['visiting', 'hire'].includes(props.page.productionKind) ? [{ value: 'held-by-company', label: t('productions.licences.states.held-by-company') }] : []),
])
const reasons = computed(() => NOT_NEEDED_REASONS.map(value => ({ value, label: t(`productions.licences.reasons.${value}`) })))
const required = () => needs({ workTitle: form.value.workTitle.trim(), ...(form.value.state === 'not-needed' && !props.licence ? { notNeededReason: form.value.notNeededReason } : {}) })

const save = () => submit(async (key) => {
  const base = `/api/productions/${encodeURIComponent(props.productionId)}/licences`
  if (props.licence) {
    const returnDueOn = form.value.returnDueOn !== (props.licence.returnDueOn ?? '') ? { returnDueOn: form.value.returnDueOn || null } : {}
    await $api(`${base}/${props.licence.id}` as string, { method: 'PATCH', body: { ...licenceBody(form.value), ...returnDueOn } })
  }
  else {
    await $api(base as string, { method: 'POST', headers: { 'idempotency-key': key }, body: { ...licenceBody(form.value), state: form.value.state, notNeededReason: form.value.state === 'not-needed' ? form.value.notNeededReason : null } })
  }
  emit('saved', t(props.licence ? 'productions.licences.changed' : 'productions.licences.added', { title: form.value.workTitle.trim() }))
})
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="licence ? t('productions.licences.edit', { title: licence.workTitle }) : t('productions.licences.new')"
  >
    <template #body>
      <UForm
        id="productions-licence"
        ref="formEl"
        :state="form"
        :validate="required"
        class="space-y-6"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <FieldGroup
          :title="t('productions.licences.work')"
          first
        >
          <UFormField
            name="workTitle"
            :label="t('productions.licences.work-title')"
            required
          >
            <UInput
              v-model="form.workTitle"
              maxlength="200"
            />
          </UFormField>
          <UFormField
            name="authors"
            :label="t('productions.licences.authors')"
            :help="t('productions.licences.authors-help')"
          >
            <UInput
              v-model="form.authors"
              maxlength="200"
            />
          </UFormField>
          <UFormField
            name="kind"
            :label="t('productions.licences.kind')"
          >
            <USelect
              v-model="form.kind"
              :items="kinds"
            />
          </UFormField>
          <UFormField
            name="rightsHolderId"
            :label="t('productions.licences.holder')"
            :help="t('productions.licences.holder-help')"
          >
            <USelectMenu
              v-model="form.rightsHolderId"
              :items="holders"
              value-key="value"
              clear
            />
          </UFormField>
          <template v-if="!licence">
            <UFormField
              name="state"
              :label="t('productions.licences.starts')"
            >
              <USelect
                v-model="form.state"
                :items="starts"
              />
            </UFormField>
            <UFormField
              v-if="form.state === 'not-needed'"
              name="notNeededReason"
              :label="t('productions.licences.reason')"
              required
            >
              <USelect
                v-model="form.notNeededReason"
                :items="reasons"
              />
            </UFormField>
          </template>
          <UFormField
            v-if="licence?.returnDueOn"
            name="returnDueOn"
            :label="t('productions.licences.return-due')"
            :help="t('productions.licences.return-due-help')"
          >
            <FieldDate v-model="form.returnDueOn" />
          </UFormField>
        </FieldGroup>
        <ProductionsLicenceTerms
          v-model="form"
          :currency="licence?.currency"
        />
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="productions-licence"
        :label="t('productions.licences.save')"
        :loading="formEl?.loading"
      />
    </template>
  </USlideover>
</template>
