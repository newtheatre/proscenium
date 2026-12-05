<!-- Ending a membership from its console page, with a note for staff (MEM-28). -->
<script setup lang="ts">
const props = defineProps<{ membershipId: string, name: string }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ ended: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()

const note = ref('')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
watch(open, (now) => {
  if (!now) return
  note.value = ''
  refusal.value = null
})
async function end() {
  refusal.value = null
  try {
    await $api(`/api/membership/memberships/${props.membershipId}/end` as string, { method: 'POST', body: { note: note.value } })
    open.value = false
    toast.add({ title: t('membership.membership.ended-toast'), color: 'success' })
    emit('ended')
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
const membershipEndForm = useFormRef('membershipEndForm')
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('membership.membership.end-title', { name })"
  >
    <template #body>
      <UForm
        id="membership-end"
        ref="membershipEndForm"
        :state="{ note }"
        :validate="() => needs({ note })"
        class="space-y-4"
        novalidate
        @submit="end"
      >
        <RefusalNotice :refusal="refusal" />
        <p class="text-sm text-muted">
          {{ t('membership.membership.end-consequence') }}
        </p>
        <UFormField
          name="note"
          :label="t('membership.membership.end-note')"
          :help="t('membership.membership.end-note-help')"
          required
        >
          <UTextarea
            v-model="note"
            maxlength="500"
            :rows="2"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="membership-end"
        color="error"
        :loading="membershipEndForm?.loading"
        :label="t('membership.membership.end')"
      />
    </template>
  </UModal>
</template>
