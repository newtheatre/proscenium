<!-- First-run setup (ID-37): the first Owner's name and address, then the theatre's name, time zone,
     country and contact address, then their passkey and recovery codes. -->
<script setup lang="ts">
import { z } from 'zod'
import type { Refusal } from '../utils/identity'
import { catalogueLabel } from '../../shared/choices'

const { t } = useT()
useSeoMeta({ title: () => t('core.setup.title') })
interface SetupState { needed: boolean, codeSet?: boolean, timeZones?: string[], countries?: string[] }
// Once the theatre is set up there is nothing here: decided before the page is made.
definePageMeta({
  middleware: async () => {
    const { data } = await useAPI<SetupState>('/api/core/setup', { key: 'core:setup' })
    if (data.value && !data.value.needed) return navigateTo('/sign-in')
  },
})
const { data: setup } = await useAPI<SetupState>('/api/core/setup', { key: 'core:setup' })

const step = ref<'owner' | 'theatre'>('owner')
const owner = reactive({ setupCode: '', name: '', address: '' })
const theatre = reactive({ name: '', timeZone: '', country: '', contactEmail: '' })
const codes = ref<string[] | null>(null)
const refusal = ref<Refusal | null>(null)
const busy = ref(false)
// What each step checks, shown beside each field.
const ownerSchema = z.object({ setupCode: z.string().trim().min(1, t('core.setup.setup-code-needed')).max(200), name: z.string().trim().min(1).max(120), address: z.email().max(254) }) // not-policy: the column's own lengths
const theatreSchema = z.object({
  name: z.string().trim().min(1, t('core.setup.theatre-name-needed')).max(80), // not-policy: core.site.name's own length
  timeZone: z.string().min(1, t('core.setup.time-zone-needed')),
  country: z.string().min(1, t('core.setup.country-needed')),
  contactEmail: z.union([z.literal(''), z.email().max(254)]), // not-policy: the setting's own length
})
const ownerForm = useTemplateRef('ownerForm')
const theatreForm = useTemplateRef('theatreForm')

const { language } = useDates()
const zoneItems = computed(() => (setup.value?.timeZones ?? []).map(z => ({ value: z, label: catalogueLabel('time-zone', z, language.value) })))
const countryItems = computed(() => (setup.value?.countries ?? [])
  .map(c => ({ value: c, label: catalogueLabel('country', c, language.value) }))
  .sort((a, b) => a.label.localeCompare(b.label, language.value)))

// Each step is a form the page handles itself: pressed before the page has woken up, its button would
// submit natively and reload setup with everything typed lost. So it waits until the page is live.
const live = ref(false)

// The browser's own zone and region are the likeliest answers, so they come chosen.
onMounted(() => {
  live.value = true
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  if (!theatre.timeZone && zone && setup.value?.timeZones?.includes(zone)) theatre.timeZone = zone
  const region = navigator.languages?.map(l => l.split('-')[1]?.toUpperCase()).find(r => r && setup.value?.countries?.includes(r))
  if (!theatre.country) theatre.country = region ?? (setup.value?.countries?.includes('GB') ? 'GB' : '')
})

function toTheatre() {
  refusal.value = null
  step.value = 'theatre'
}

// A refusal about the Owner sends the person back to the first step, with the field marked.
function showRefusal(answer: Refusal) {
  refusal.value = answer
  const errors = fieldErrors(answer)
  const theirs = errors.filter(e => !e.name.startsWith('theatre.'))
  if (theirs.length) {
    step.value = 'owner'
    nextTick(() => ownerForm.value?.setErrors(theirs))
  }
  else theatreForm.value?.setErrors(errors.map(e => ({ ...e, name: e.name.replace(/^theatre\./, '') })))
}

async function start() {
  busy.value = true
  refusal.value = null
  const options = await callIdentity<{ options: Parameters<typeof makePasskey>[0] }>('/api/core/setup/start', { ...owner, theatre })
  const made = options.ok ? await makePasskey(options.data.options) : options
  const saved = made.ok ? await callIdentity<{ recoveryCodes: string[] }>('/api/core/setup/passkey', { response: made.data }) : made
  busy.value = false
  if (saved.ok) codes.value = saved.data.recoveryCodes
  else showRefusal(saved.refusal)
}

async function finish(code: string) {
  const answer = await callIdentity<{ next: string }>('/api/core/setup/finish', { code })
  if (answer.ok) return arriveSignedIn(answer.data)
  refusal.value = answer.refusal
}

const description = computed(() => {
  if (codes.value) return undefined
  return step.value === 'owner'
    ? t('core.setup.step-owner')
    : t('core.setup.step-theatre')
})
</script>

<template>
  <IdentityCard
    :title="t('core.setup.title')"
    :description="description"
  >
    <RefusalNotice :refusal="refusal" />
    <UAlert
      v-if="setup?.needed && setup.codeSet === false"
      color="warning"
      variant="subtle"
      icon="i-lucide-key-round"
      :title="t('core.setup.no-code-title')"
      :description="t('core.setup.no-code-body')"
    />
    <UForm
      v-else-if="!codes && step === 'owner'"
      ref="ownerForm"
      :schema="ownerSchema"
      :state="owner"
      class="flex flex-col gap-4"
      novalidate
      @submit="toTheatre"
    >
      <UFormField
        :label="t('core.setup.setup-code')"
        name="setupCode"
        :help="t('core.setup.setup-code-help')"
      >
        <UInput
          v-model="owner.setupCode"
          type="password"
          autocomplete="off"
        />
      </UFormField>
      <UFormField
        :label="t('core.setup.owner-name')"
        name="name"
      >
        <UInput
          v-model="owner.name"
          autocomplete="name"
        />
      </UFormField>
      <UFormField
        :label="t('core.setup.owner-address')"
        name="address"
      >
        <UInput
          v-model="owner.address"
          type="email"
          autocomplete="email"
        />
      </UFormField>
      <UButton
        type="submit"
        block
        :disabled="!live"
        trailing-icon="i-lucide-arrow-right"
        :label="t('core.setup.next')"
      />
    </UForm>
    <UForm
      v-else-if="!codes"
      ref="theatreForm"
      :schema="theatreSchema"
      :state="theatre"
      class="flex flex-col gap-4"
      novalidate
      @submit="start"
    >
      <UFormField
        :label="t('core.setup.theatre-name')"
        name="name"
        :help="t('core.setup.theatre-name-help')"
      >
        <UInput
          v-model="theatre.name"
          autocomplete="organization"
        />
      </UFormField>
      <UFormField
        :label="t('core.setup.time-zone')"
        name="timeZone"
        :help="t('core.setup.time-zone-place')"
      >
        <USelectMenu
          v-model="theatre.timeZone"
          :items="zoneItems"
          value-key="value"
          :search-input="{ placeholder: t('core.setup.time-zone-search') }"
          :placeholder="t('core.setup.choose')"
          virtualize
        />
      </UFormField>
      <UFormField
        :label="t('core.setup.country')"
        name="country"
      >
        <USelectMenu
          v-model="theatre.country"
          :items="countryItems"
          value-key="value"
          :search-input="{ placeholder: t('core.setup.country-search') }"
          :placeholder="t('core.setup.choose')"
          virtualize
        />
      </UFormField>
      <UFormField
        :label="t('core.setup.contact')"
        name="contactEmail"
        :help="t('core.setup.contact-help')"
      >
        <UInput
          v-model="theatre.contactEmail"
          type="email"
          autocomplete="email"
        />
      </UFormField>
      <UAlert
        color="warning"
        variant="subtle"
        icon="i-lucide-mail-warning"
        :title="t('core.setup.no-email.title')"
        :description="t('core.setup.no-email.description')"
      />
      <p class="text-sm text-muted">
        {{ t('core.setup.passkey-explained') }}
        <ULink
          to="https://passkeys.dev/"
          target="_blank"
          class="text-primary underline"
        >{{ t('core.setup.what-is-a-passkey') }}</ULink>
      </p>
      <div class="flex flex-col gap-2">
        <UButton
          type="submit"
          block
          icon="i-lucide-key-round"
          :loading="busy"
          :disabled="!live"
          :label="t('core.setup.make-passkey')"
        />
        <UButton
          block
          color="neutral"
          variant="ghost"
          icon="i-lucide-arrow-left"
          :disabled="busy"
          :label="t('core.setup.back')"
          @click="step = 'owner'"
        />
      </div>
    </UForm>
    <RecoveryCodes
      v-else-if="codes"
      :codes="codes"
      @kept="finish"
    />
  </IdentityCard>
</template>
