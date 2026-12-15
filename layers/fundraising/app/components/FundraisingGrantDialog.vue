<!-- A new grant application, or a change to one (FR-49, screen 28): what it is for, the funder and
     their contact, the fund an award is credited to, who leads it and the funder's deadline. -->
<script setup lang="ts">
import type { Grant } from '../composables/useGrantText'

/** undefined: closed; null: a new application. */
const props = defineProps<{ grant: Grant | null | undefined }>()
const emit = defineEmits<{ close: [], saved: [id: string] }>()
const { t, $api, toRefusal, fieldErrors, toast, formEl } = useFundraisingForm()
const { data: options, execute } = await useAPI<{ funds: { id: string, name: string }[], companies: { id: string, title: string }[] }>('/api/fundraising/grants/options', { key: 'fundraising:grant-options', immediate: false })
const blank = () => ({
  title: '', funderName: '', contactName: '', contactEmail: '', fundId: undefined as string | undefined,
  productionId: null as string | null, leadId: undefined as string | undefined, deadlineAt: null as number | null, funderCompanyId: null as string | null,
})
const form = reactive(blank())
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const open = computed({ get: () => props.grant !== undefined, set: (v) => { if (!v) emit('close') } })
const fundFixed = computed(() => props.grant?.state === 'awarded')
const fundItems = computed(() => (options.value?.funds ?? []).map(f => ({ value: f.id, label: f.name })))
let idempotency = ''
watch(() => props.grant, (g) => {
  if (g === undefined) return
  if (!options.value) void execute()
  Object.assign(form, blank(), g
    ? { title: g.title, funderName: g.funderName, contactName: g.contactName ?? '', contactEmail: g.contactEmail ?? '', fundId: g.fundId, productionId: g.productionId, leadId: g.leadId, deadlineAt: g.deadlineAt, funderCompanyId: g.funderCompanyId }
    : {})
  refusal.value = null
  idempotency = crypto.randomUUID()
})

const validate = () => needs({ title: form.title, funderName: form.funderName, fundId: form.fundId, leadId: form.leadId })
const body = () => ({
  title: form.title.trim(), funderName: form.funderName.trim(), contactName: form.contactName.trim() || null, contactEmail: form.contactEmail.trim() || null,
  fundId: form.fundId, productionId: form.productionId, leadId: form.leadId, deadlineAt: form.deadlineAt, funderCompanyId: form.funderCompanyId,
})

// A company chosen names the funder too, unless a name is already typed.
function chooseCompany(id: string | null | undefined) {
  form.funderCompanyId = id ?? null
  const company = options.value?.companies.find(c => c.id === id)
  if (company && !form.funderName.trim()) form.funderName = company.title
}

async function save() {
  refusal.value = null
  try {
    const saved = props.grant
      ? await $api<{ grantId: string }>(`/api/fundraising/grants/${props.grant.id}` as string, { method: 'PATCH', body: body() })
      : await $api<{ grantId: string }>('/api/fundraising/grants', { method: 'POST', headers: { 'idempotency-key': idempotency }, body: body() })
    toast.add({ title: t('fundraising.grant.saved'), color: 'success' })
    emit('saved', saved.grantId)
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
    :title="t(grant ? 'fundraising.grant.edit' : 'fundraising.grant.new')"
    :ui="{ content: 'sm:max-w-2xl' }"
  >
    <template #body>
      <UForm
        id="fundraising-grant"
        ref="formEl"
        :state="form"
        :validate="validate"
        class="space-y-6"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <FieldGroup :title="t('fundraising.grant.application')">
          <UFormField
            name="title"
            :label="t('fundraising.grant.title')"
            :help="t('fundraising.grant.title-help')"
            required
          >
            <UInput
              v-model="form.title"
              maxlength="120"
            />
          </UFormField>
          <UFormField
            name="fundId"
            :label="t('fundraising.grant.fund')"
            :help="t('fundraising.grant.fund-help')"
            required
          >
            <USelect
              v-model="form.fundId"
              :items="fundItems"
              :disabled="fundFixed"
            />
          </UFormField>
          <UFormField
            name="productionId"
            :label="t('fundraising.grant.production')"
          >
            <FieldRecord
              v-model="form.productionId"
              record="core.production"
            />
          </UFormField>
          <UFormField
            name="leadId"
            :label="t('fundraising.grant.lead')"
            :help="t('fundraising.grant.lead-help')"
            required
          >
            <PersonPicker v-model="form.leadId" />
          </UFormField>
          <UFormField
            name="deadlineAt"
            :label="t('fundraising.grant.deadline')"
          >
            <FieldDateTime v-model="form.deadlineAt" />
          </UFormField>
        </FieldGroup>
        <FieldGroup :title="t('fundraising.grant.funder')">
          <UFormField
            v-if="options?.companies.length"
            name="funderCompanyId"
            :label="t('fundraising.grant.funder-company')"
            :help="t('fundraising.grant.funder-company-help')"
          >
            <USelectMenu
              :model-value="form.funderCompanyId ?? undefined"
              :items="options.companies"
              value-key="id"
              label-key="title"
              :search-input="{ placeholder: t('fundraising.grant.funder-company-search') }"
              :placeholder="t('fundraising.grant.not-a-company')"
              clear
              @update:model-value="chooseCompany"
            />
          </UFormField>
          <UFormField
            name="funderName"
            :label="t('fundraising.grant.funder-name')"
            required
          >
            <UInput
              v-model="form.funderName"
              maxlength="120"
            />
          </UFormField>
          <UFormField
            name="contactName"
            :label="t('fundraising.grant.contact-name')"
          >
            <UInput
              v-model="form.contactName"
              maxlength="120"
            />
          </UFormField>
          <UFormField
            name="contactEmail"
            :label="t('fundraising.grant.contact-email')"
          >
            <UInput
              v-model="form.contactEmail"
              type="email"
            />
          </UFormField>
        </FieldGroup>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="fundraising-grant"
        :loading="formEl?.loading"
        :label="t('fundraising.grant.save')"
      />
    </template>
  </UModal>
</template>
