<!-- Confirm or decline a request (SP-26, rule A4), from the list of requests or the booking's own page:
     a note the booker is sent (needed to decline), the owner's reference for a room booked elsewhere
     (E2), the whole series at once (A7), and the bookings a confirm would move aside (B1 to B3). -->
<script setup lang="ts">
export interface DecideRow {
  id: string
  title: string
  external: boolean
  seriesId: string | null
  /** How many of the series' dates wait. */
  dates: number
  bookedForName: string
  bumps: { title: string, bookedForName: string, startsAt: number, endsAt: number }[]
  /** Confirmed at once with Undo (A4): it moves nothing aside or along and nothing else owns it. */
  plain: boolean
}

const props = defineProps<{ row: DecideRow | null, verb: 'confirm' | 'decline' }>()
const emit = defineEmits<{ decided: [] }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useT()
const { $api } = useNuxtApp()
const dates = useDates()
const toast = useToast()

const answer = reactive({ note: '', reference: '', whole: true, overrideReason: '' })
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const formEl = useFormRef('formEl')
watch(open, (now) => {
  if (!now) return
  Object.assign(answer, { note: '', reference: '', whole: true, overrideReason: '' })
  refusal.value = null
})
const wholeSeries = computed(() => !!props.row?.seriesId && !props.row.external && answer.whole)
const validate = () => {
  if (!props.row) return []
  if (props.verb === 'decline') return needs({ note: answer.note })
  return props.row.external ? needs({ reference: answer.reference }) : []
}
// B3: a booking in the way has come inside the notice; a holder of booking.override may give a reason.
const askOverride = computed(() => refusal.value?.code === 'spaces.bump.notice' || answer.overrideReason.length > 0)
async function send() {
  const row = props.row
  if (!row) return
  refusal.value = null
  try {
    const body = props.verb === 'confirm' ? { note: answer.note.trim() || null, reference: answer.reference.trim() || null, overrideReason: answer.overrideReason.trim() || null } : { note: answer.note.trim() }
    if (wholeSeries.value) await $api(`/api/spaces/series/${row.seriesId}/${props.verb}`, { method: 'POST', body: { note: body.note } })
    else await $api(`/api/spaces/bookings/${row.id}/${props.verb}`, { method: 'POST', body })
    toast.add({ title: t(props.verb === 'confirm' ? 'spaces.requests.confirmed' : 'spaces.requests.declined', { name: row.bookedForName }), color: 'success' })
    open.value = false
    emit('decided')
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="row ? t(`spaces.requests.${verb}-title`, { title: row.title }) : ''"
  >
    <template #body>
      <UForm
        id="spaces-decide"
        ref="formEl"
        :state="answer"
        :validate="validate"
        class="space-y-4"
        novalidate
        @submit="send"
      >
        <UAlert
          v-if="verb === 'confirm' && row?.bumps.length"
          color="warning"
          variant="subtle"
          icon="i-lucide-triangle-alert"
          :title="t('spaces.requests.bumps-title', { count: row.bumps.length })"
          :description="t('spaces.requests.bumps-help')"
        >
          <template #actions>
            <ul class="list-disc pl-5 text-sm">
              <li
                v-for="(b, i) in row.bumps"
                :key="i"
              >
                {{ t('spaces.requests.bumps-line', { title: b.title, name: b.bookedForName, when: dates.range(b.startsAt, b.endsAt, 'dateTime') }) }}
              </li>
            </ul>
          </template>
        </UAlert>
        <UFormField
          v-if="verb === 'confirm' && row?.external"
          name="reference"
          :label="t('spaces.requests.reference')"
          :help="t('spaces.requests.reference-help')"
          required
        >
          <UInput
            v-model="answer.reference"
            :maxlength="120"
          />
        </UFormField>
        <UCheckbox
          v-if="row?.seriesId && !row.external"
          v-model="answer.whole"
          :label="t('spaces.requests.whole-series', { count: row.dates })"
          :description="t('spaces.requests.whole-series-help')"
        />
        <UFormField
          name="note"
          :label="t('spaces.requests.note')"
          :help="t('spaces.requests.note-help')"
          :required="verb === 'decline'"
        >
          <UTextarea
            v-model="answer.note"
            :rows="3"
            :maxlength="500"
          />
        </UFormField>
        <UFormField
          v-if="verb === 'confirm' && askOverride"
          name="overrideReason"
          :label="t('spaces.book.override')"
          :help="t('spaces.requests.override-help')"
        >
          <UTextarea
            v-model="answer.overrideReason"
            :rows="2"
            :maxlength="300"
          />
        </UFormField>
        <RefusalNotice :refusal="refusal" />
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="spaces-decide"
        :color="verb === 'decline' ? 'error' : 'primary'"
        :loading="formEl?.loading"
        :label="verb === 'decline' ? t('spaces.requests.decline') : t('spaces.requests.confirm')"
      />
      <UButton
        color="neutral"
        variant="ghost"
        :label="t('spaces.book.cancel')"
        @click="open = false"
      />
    </template>
  </UModal>
</template>
