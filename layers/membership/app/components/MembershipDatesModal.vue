<!-- Correcting a membership's dates from its console page, with a note for staff (MEM-28). An
     indefinite membership may be left without an end. -->
<script setup lang="ts">
const props = defineProps<{ membershipId: string, name: string, startsOn: string | null, endsOn: string | null, indefinite: boolean }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()

const dates = reactive({ startsOn: '', endsOn: '', note: '' })
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
watch(open, (now) => {
  if (!now) return
  Object.assign(dates, { startsOn: props.startsOn ?? '', endsOn: props.endsOn ?? '', note: '' })
  refusal.value = null
})
async function save() {
  refusal.value = null
  try {
    await $api(`/api/membership/memberships/${props.membershipId}/dates` as string, { method: 'POST', body: { startsOn: dates.startsOn, endsOn: dates.endsOn || null, note: dates.note } })
    open.value = false
    toast.add({ title: t('membership.membership.dates-toast'), color: 'success' })
    emit('saved')
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
const membershipDatesForm = useFormRef('membershipDatesForm')
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('membership.membership.dates-title', { name })"
  >
    <template #body>
      <UForm
        id="membership-dates"
        ref="membershipDatesForm"
        :state="dates"
        :validate="() => needs({ startsOn: dates.startsOn, endsOn: indefinite ? true : dates.endsOn, note: dates.note })"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <p class="text-sm text-muted">
          {{ t('membership.membership.dates-consequence') }}
        </p>
        <UFormField
          name="startsOn"
          :label="t('membership.membership.starts')"
          required
        >
          <FieldDate v-model="dates.startsOn" />
        </UFormField>
        <UFormField
          name="endsOn"
          :label="t('membership.membership.ends')"
          :help="indefinite ? t('membership.membership.dates-end-help') : undefined"
          :required="!indefinite"
        >
          <FieldDate
            v-model="dates.endsOn"
            :min="dates.startsOn || undefined"
          />
        </UFormField>
        <UFormField
          name="note"
          :label="t('membership.membership.end-note')"
          :help="t('membership.membership.end-note-help')"
          required
        >
          <UTextarea
            v-model="dates.note"
            maxlength="500"
            :rows="2"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="membership-dates"
        :loading="membershipDatesForm?.loading"
        :label="t('membership.membership.dates-save')"
      />
    </template>
  </UModal>
</template>
