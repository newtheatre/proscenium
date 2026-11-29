<!-- A new sponsorship, or a change to one (FR-30, screen C12): the sponsor and their contact, the
     terms (level, what it covers, the money or support in kind and the term) and how they are
     thanked. The terms are fixed once agreed; a renewal makes a new term. -->
<script setup lang="ts">
import type { Sponsorship } from '../composables/useSponsorshipText'

/** undefined: closed; null: a new sponsorship. */
const props = defineProps<{ sponsorship: Sponsorship | null | undefined }>()
const emit = defineEmits<{ close: [], saved: [id: string] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const toast = useToast()
const formEl = useFormRef('formEl')
const { options, load } = await useSponsorshipOptions()
const blank = () => ({
  sponsorName: '', contactName: '', contactEmail: '', levelTermId: undefined as string | undefined, covers: 'theatre' as Sponsorship['covers'],
  seasonId: undefined as string | undefined, productionId: null as string | null, amountMinor: 0 as number | null, inKind: '',
  startsOn: '', endsOn: '', acknowledge: true, link: '', lookedAfterBy: undefined as string | undefined, note: '', companyId: undefined as string | undefined,
})
const form = reactive(blank())
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const open = computed({ get: () => props.sponsorship !== undefined, set: (v) => { if (!v) emit('close') } })
const termsFixed = computed(() => !!props.sponsorship && props.sponsorship.state !== 'proposed')
let idempotency = ''
const fromSponsorship = (s: Sponsorship) => ({
  sponsorName: s.sponsorName, contactName: s.contactName ?? '', contactEmail: s.contactEmail ?? '', levelTermId: s.levelTermId ?? undefined,
  covers: s.covers, seasonId: s.seasonId ?? undefined, productionId: s.productionId, amountMinor: s.amountMinor, inKind: s.inKind ?? '',
  startsOn: s.startsOn, endsOn: s.endsOn, acknowledge: s.acknowledge, link: s.link ?? '', lookedAfterBy: s.lookedAfterBy ?? undefined, note: s.note ?? '',
  companyId: s.companyId ?? undefined,
})
watch(() => props.sponsorship, (s) => {
  if (s === undefined) return
  load()
  Object.assign(form, blank(), s ? fromSponsorship(s) : {})
  refusal.value = null
  idempotency = crypto.randomUUID()
})

// A company chosen names the sponsor too, unless a name is already typed.
function chooseCompany(id: string | null | undefined) {
  form.companyId = id ?? undefined
  const company = options.value?.companies.find(c => c.id === id)
  if (company && !form.sponsorName.trim()) form.sponsorName = company.title
}

function validate() {
  const errors = needs({ sponsorName: form.sponsorName, startsOn: form.startsOn, endsOn: form.endsOn })
  if (form.startsOn && form.endsOn && form.endsOn <= form.startsOn) errors.push({ name: 'endsOn', message: t('fundraising.sponsorship.ends-first') })
  if (form.covers === 'season' && !form.seasonId) errors.push({ name: 'seasonId', message: t('fundraising.sponsorship.season-needed') })
  if (form.covers === 'production' && !form.productionId) errors.push({ name: 'productionId', message: t('fundraising.sponsorship.production-needed') })
  if (form.link && !form.link.startsWith('https://')) errors.push({ name: 'link', message: t('fundraising.sponsorship.link-https') })
  return errors
}

const body = () => ({
  sponsorName: form.sponsorName.trim(), contactName: form.contactName.trim() || null, contactEmail: form.contactEmail.trim() || null,
  levelTermId: form.levelTermId ?? null, covers: form.covers, seasonId: form.covers === 'season' ? form.seasonId ?? null : null,
  productionId: form.covers === 'production' ? form.productionId : null, amountMinor: form.amountMinor ?? 0, inKind: form.inKind.trim() || null,
  startsOn: form.startsOn, endsOn: form.endsOn, acknowledge: form.acknowledge, link: form.link.trim() || null,
  lookedAfterBy: form.lookedAfterBy ?? null, note: form.note.trim() || null, companyId: form.companyId ?? null,
})

async function save() {
  refusal.value = null
  try {
    const saved = props.sponsorship
      ? await $api<{ sponsorshipId: string }>(`/api/fundraising/sponsorships/${props.sponsorship.id}` as string, { method: 'PATCH', body: body() })
      : await $api<{ sponsorshipId: string }>('/api/fundraising/sponsorships', { method: 'POST', headers: { 'idempotency-key': idempotency }, body: body() })
    toast.add({ title: t('fundraising.sponsorship.saved'), color: 'success' })
    emit('saved', saved.sponsorshipId)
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
    :title="t(sponsorship ? 'fundraising.sponsorship.edit' : 'fundraising.sponsorship.new')"
    :ui="{ content: 'sm:max-w-2xl' }"
  >
    <template #body>
      <UForm
        id="fundraising-sponsorship"
        ref="formEl"
        :state="form"
        :validate="validate"
        class="space-y-6"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <FieldGroup :title="t('fundraising.sponsorship.sponsor')">
          <UFormField
            v-if="options?.companies.length"
            name="companyId"
            :label="t('fundraising.sponsorship.company')"
            :help="t('fundraising.sponsorship.company-help')"
          >
            <USelectMenu
              :model-value="form.companyId"
              :items="options.companies"
              value-key="id"
              label-key="title"
              :search-input="{ placeholder: t('fundraising.sponsorship.company-search') }"
              :placeholder="t('fundraising.sponsorship.no-company')"
              clear
              @update:model-value="chooseCompany"
            />
          </UFormField>
          <UFormField
            name="sponsorName"
            :label="t('fundraising.sponsorship.sponsor-name')"
            :help="t('fundraising.sponsorship.sponsor-name-help')"
            required
          >
            <UInput
              v-model="form.sponsorName"
              maxlength="120"
            />
          </UFormField>
          <UFormField
            name="contactName"
            :label="t('fundraising.sponsorship.contact-name')"
          >
            <UInput
              v-model="form.contactName"
              maxlength="120"
            />
          </UFormField>
          <UFormField
            name="contactEmail"
            :label="t('fundraising.sponsorship.contact-email')"
          >
            <UInput
              v-model="form.contactEmail"
              type="email"
            />
          </UFormField>
          <UFormField
            name="lookedAfterBy"
            :label="t('fundraising.sponsorship.looked-after-by')"
            :help="t('fundraising.sponsorship.looked-after-by-help')"
          >
            <PersonPicker v-model="form.lookedAfterBy" />
          </UFormField>
        </FieldGroup>
        <FundraisingSponsorshipTerms
          v-model="form"
          :options="options"
          :fixed="termsFixed"
        />
        <FieldGroup :title="t('fundraising.sponsorship.thanks')">
          <UCheckbox
            v-model="form.acknowledge"
            name="acknowledge"
            :label="t('fundraising.sponsorship.acknowledge')"
            :description="t('fundraising.sponsorship.acknowledge-help')"
          />
          <UFormField
            name="link"
            :label="t('fundraising.sponsorship.link')"
          >
            <UInput
              v-model="form.link"
              type="url"
              placeholder="https://"
            />
          </UFormField>
          <UFormField
            name="note"
            :label="t('fundraising.sponsorship.note')"
          >
            <UTextarea
              v-model="form.note"
              :rows="3"
              maxlength="2000"
            />
          </UFormField>
        </FieldGroup>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="fundraising-sponsorship"
        :loading="formEl?.loading"
        :label="t('fundraising.sponsorship.save')"
      />
    </template>
  </UModal>
</template>
