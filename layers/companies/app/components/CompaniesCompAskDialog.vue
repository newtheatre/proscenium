<!-- Asking for complimentary tickets for one production (CO-49, CT5 to CT8): the performance, who they
     are for and how many. It says before sending whether they go at once or wait for the box office. -->
<script setup lang="ts">
import type { CompTickets } from '../../shared/views'

const props = defineProps<{ companyId: string, offer: CompTickets['offers'][number], needsApproval: boolean }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ asked: [issued: boolean, name: string] }>()
const { t } = useT()
const dates = useDates()
const { $api } = useNuxtApp()

const form = reactive({ performanceId: '', quantity: 1 as number | null, name: '', email: '' })
const performances = computed(() => props.offer.performances.map(p => ({ value: p.id, label: p.label ? `${dates.dateTime(p.startsAt)}, ${p.label}` : dates.dateTime(p.startsAt) })))
const { formEl, refusal, submit: send } = useDialogSave(open, () => {
  Object.assign(form, { performanceId: props.offer.performances.length === 1 ? props.offer.performances[0]!.id : '', quantity: 1, name: '', email: '' })
})
const within = computed(() => !props.needsApproval && (form.quantity ?? 0) <= props.offer.left)
const outcome = computed(() => t(within.value ? 'companies.tickets.ask.at-once' : props.needsApproval ? 'companies.tickets.ask.waits-always' : 'companies.tickets.ask.waits-beyond'))

const submit = () => send(async (key) => {
  const out = await $api<{ issued: boolean }>(`/api/companies/${encodeURIComponent(props.companyId)}/comps/asks` as string, { method: 'POST', body: { ...form }, headers: { 'idempotency-key': key } })
  emit('asked', out.issued, form.name)
})
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('companies.tickets.ask.title', { title: offer.title })"
    :description="t('companies.tickets.ask.description')"
  >
    <template #body>
      <UForm
        id="company-comp-ask"
        ref="formEl"
        :state="form"
        :validate="() => needs({ performanceId: form.performanceId, quantity: form.quantity, name: form.name, email: form.email })"
        class="space-y-4"
        novalidate
        @submit="submit"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="performanceId"
          :label="t('companies.tickets.ask.performance')"
          required
        >
          <USelect
            v-model="form.performanceId"
            :items="performances"
            :placeholder="t('companies.tickets.ask.choose')"
          />
        </UFormField>
        <UFormField
          name="name"
          :label="t('companies.field.person-name')"
          :help="t('companies.tickets.ask.name-help')"
          required
        >
          <UInput
            v-model="form.name"
            maxlength="120"
            autocomplete="off"
          />
        </UFormField>
        <UFormField
          name="email"
          :label="t('companies.field.email')"
          :help="t('companies.tickets.ask.email-help')"
          required
        >
          <UInput
            v-model="form.email"
            type="email"
            maxlength="254"
            autocomplete="off"
          />
        </UFormField>
        <UFormField
          name="quantity"
          :label="t('companies.comps.asks.tickets')"
          :help="t('companies.tickets.left', { count: offer.left })"
          required
        >
          <FieldNumber
            v-model="form.quantity"
            :min="1"
            :max="50"
          />
        </UFormField>
        <p
          class="flex items-start gap-2 text-sm text-muted"
          aria-live="polite"
        >
          <UIcon
            :name="within ? 'i-lucide-send' : 'i-lucide-hourglass'"
            class="mt-0.5 size-4 shrink-0"
            aria-hidden="true"
          />
          {{ outcome }}
        </p>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="company-comp-ask"
        :label="t(within ? 'companies.tickets.ask.send' : 'companies.tickets.ask.ask')"
      />
    </template>
  </UModal>
</template>
