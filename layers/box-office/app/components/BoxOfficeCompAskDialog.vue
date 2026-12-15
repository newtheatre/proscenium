<!-- Asking for complimentary tickets for someone: a performance, seats if they matter, how many, who and
     why. With approval off the same form issues them at once. Undo withdraws a request nobody has
     decided yet. -->
<script setup lang="ts">
import { compsInput } from '../../server/input'
import type { CompOffer } from '../composables/useComps'

const props = defineProps<{ performances: CompOffer[], direct: boolean, preset?: string }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ changed: [] }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const { dateTime } = useDates()
const toast = useToast()
const { offer } = useUndo()
const askForm = useFormRef('askForm')

const { data: reasons } = await useAPI<{ terms: { id: string, label: string }[] }>('/api/core/vocabularies/box-office.comp-reason/terms', { key: 'box-office:comp-reasons', default: () => ({ terms: [] }) })

// A select item cannot have an empty value, so Any seats has a word of its own.
const ANY = 'any'
const blank = () => ({ performanceId: '', bandId: ANY, quantity: 1, name: '', email: '', reasonTermId: '' })
const form = ref(blank())
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const words = (key: string) => t(`box-office.comps.ask.${key}${props.direct ? '-direct' : ''}`)
watch(open, (now) => {
  if (!now) return
  // Asked from a performance's own section, that performance is chosen already.
  form.value = { ...blank(), performanceId: props.preset ?? '' }
  refusal.value = null
})

const performanceItems = computed(() => props.performances.map(p => ({ value: p.id, label: `${p.title}, ${dateTime(p.startsAt)}` })))
// Seats are optional: left at Any, the band with most room is taken, and the approver sees which.
const bandItems = computed(() => [
  { value: ANY, label: t('box-office.comps.ask.any-band') },
  ...(props.performances.find(p => p.id === form.value.performanceId)?.bands ?? []).map(b => ({ value: b.id, label: b.name })),
])
const reasonItems = computed(() => (reasons.value?.terms ?? []).map(r => ({ value: r.id, label: r.label })))
watch(() => form.value.performanceId, () => {
  form.value.bandId = ANY
})

async function ask() {
  refusal.value = null
  try {
    const { requestId, issued } = await $api<{ requestId: string, issued: boolean }>('/api/box-office/comps', { method: 'POST', body: { ...form.value, bandId: form.value.bandId === ANY ? undefined : form.value.bandId || undefined, name: form.value.name.trim() || undefined, email: form.value.email.trim() } })
    open.value = false
    emit('changed')
    // Tickets issued at once have been sent: there is nothing to undo.
    if (issued) {
      toast.add({ title: t('box-office.comps.issued'), color: 'success' })
      return
    }
    offer(t('box-office.comps.asked'), async () => {
      await $api(`/api/box-office/comps/${encodeURIComponent(requestId)}/withdraw`, { method: 'POST', body: {} })
      emit('changed')
    })
  }
  catch (e) {
    refusal.value = toRefusal(e)
    askForm.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="words('title')"
    :description="words('description')"
  >
    <template #body>
      <UForm
        id="comps-ask-form"
        ref="askForm"
        class="space-y-4"
        :schema="compsInput"
        :state="form"
        novalidate
        @submit="ask"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="performanceId"
          :label="t('box-office.comps.ask.performance')"
          required
        >
          <USelectMenu
            v-model="form.performanceId"
            value-key="value"
            :items="performanceItems"
          />
        </UFormField>
        <UFormField
          name="bandId"
          :label="t('box-office.comps.ask.band')"
          :help="t('box-office.comps.ask.band-help')"
        >
          <USelectMenu
            v-model="form.bandId"
            value-key="value"
            :items="bandItems"
            :disabled="!form.performanceId"
          />
        </UFormField>
        <UFormField
          name="quantity"
          :label="t('box-office.comps.ask.quantity')"
          required
        >
          <FieldNumber
            v-model="form.quantity"
            :min="1"
          />
        </UFormField>
        <UFormField
          name="name"
          :label="t('box-office.comps.ask.name')"
        >
          <UInput
            v-model="form.name"
            maxlength="120"
            autocomplete="off"
          />
        </UFormField>
        <UFormField
          name="email"
          :label="t('box-office.comps.ask.email')"
          :help="words('email-help')"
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
          name="reasonTermId"
          :label="t('box-office.comps.ask.reason')"
          required
        >
          <USelectMenu
            v-model="form.reasonTermId"
            value-key="value"
            :items="reasonItems"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="comps-ask-form"
        :loading="askForm?.loading"
        :label="words('button')"
      />
    </template>
  </UModal>
</template>
