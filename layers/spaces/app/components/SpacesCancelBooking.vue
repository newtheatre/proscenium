<!-- Staff cancelling someone else's booking (SP-18): they say why, and the booker is sent the note.
     A booking held for something already agreed, such as a confirmed hire, says so first. -->
<script setup lang="ts">
import type { BookingLink } from '../../shared/booking-link'

const props = defineProps<{ booking: { id: string, bookedForName: string, links: BookingLink[] } }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ cancelled: [late: boolean] }>()

const { t } = useT()
const { $api } = useNuxtApp()
const state = reactive({ note: '' })
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const cancelEl = useFormRef('cancelEl')

watch(open, (now) => {
  if (!now) return
  state.note = ''
  refusal.value = null
})

async function send() {
  refusal.value = null
  try {
    const { late } = await $api<{ late: boolean }>(`/api/spaces/bookings/${props.booking.id}/cancel`, { method: 'POST', body: { note: state.note.trim() || null } })
    open.value = false
    emit('cancelled', late)
  }
  catch (e) { refusal.value = toRefusal(e) }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('spaces.booking-page.cancel-for', { name: booking.bookedForName })"
  >
    <template #body>
      <UForm
        id="spaces-booking-cancel"
        ref="cancelEl"
        :state="state"
        :validate="() => needs({ note: state.note })"
        class="space-y-4"
        novalidate
        @submit="send"
      >
        <SpacesBookingLinks
          :links="booking.links"
          agreed-only
        />
        <UFormField
          :label="t('spaces.booking-page.cancel-note')"
          name="note"
          :help="t('spaces.booking-page.cancel-note-help')"
          required
        >
          <UTextarea
            v-model="state.note"
            :rows="3"
            :maxlength="500"
          />
        </UFormField>
        <RefusalNotice :refusal="refusal" />
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="spaces-booking-cancel"
        color="error"
        :loading="cancelEl?.loading"
        :label="t('spaces.booking-page.cancel-button')"
      />
      <UButton
        color="neutral"
        variant="ghost"
        :label="t('spaces.booking-page.keep')"
        @click="open = false"
      />
    </template>
  </UModal>
</template>
