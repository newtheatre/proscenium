<!-- Changing a booking's title, head count and notes (SP-18), in a dialog on the booking's page. The
     time and the room change through the move dialogs instead. -->
<script setup lang="ts">
const props = defineProps<{ booking: { id: string, title: string, attendees: number | null, notes: string | null } }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ saved: [] }>()

const { t } = useT()
const { $api } = useNuxtApp()
const toast = useToast()
const details = reactive({ title: '', attendees: null as number | null, notes: '' })
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const detailsEl = useFormRef('detailsEl')

watch(open, (now) => {
  if (!now) return
  Object.assign(details, { title: props.booking.title, attendees: props.booking.attendees, notes: props.booking.notes ?? '' })
  refusal.value = null
}, { immediate: true })

async function save() {
  refusal.value = null
  try {
    await $api(`/api/spaces/bookings/${props.booking.id}`, { method: 'PATCH', body: { title: details.title.trim(), attendees: details.attendees, notes: details.notes.trim() || null } })
    open.value = false
    toast.add({ title: t('spaces.booking-page.saved'), color: 'success' })
    emit('saved')
  }
  catch (e) { refusal.value = toRefusal(e) }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('spaces.booking-page.edit')"
  >
    <template #body>
      <UForm
        id="spaces-booking-details"
        ref="detailsEl"
        :state="details"
        :validate="() => needs({ title: details.title })"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <UFormField
          :label="t('spaces.book.what')"
          name="title"
          required
        >
          <UInput
            v-model="details.title"
            :maxlength="120"
          />
        </UFormField>
        <UFormField :label="t('spaces.book.attendees')">
          <FieldNumber
            v-model="details.attendees"
            :min="1"
            :max="10000"
          />
        </UFormField>
        <UFormField :label="t('spaces.book.notes')">
          <UTextarea
            v-model="details.notes"
            :rows="3"
            :maxlength="1000"
          />
        </UFormField>
        <RefusalNotice :refusal="refusal" />
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="spaces-booking-details"
        :loading="detailsEl?.loading"
        :label="t('spaces.booking-page.save')"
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
