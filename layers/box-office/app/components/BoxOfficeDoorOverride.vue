<!-- "Admit anyway" at the live door (R-30): the steward picks a reason from the theatre's list
     (box-office.override-reason) and the ticket whose requirement is not met goes in. -->
<script setup lang="ts">
export interface DoorReason { id: string, label: string }

const props = defineProps<{
  /** The ticket type and why it is not met, said in the window's description. */
  override?: { ticketType: string, reason: string | null }
  /** Admits the ticket with the reason chosen; the window spins until it settles. */
  admit: (reason: DoorReason) => Promise<void>
}>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useT()
const { $api } = useNuxtApp()

const reasons = ref<DoorReason[]>([])
const reasonId = ref<string | undefined>()
watch(open, async (now) => {
  if (!now) return
  reasonId.value = undefined
  if (!reasons.value.length) reasons.value = (await $api<{ terms: DoorReason[] }>('/api/core/vocabularies/box-office.override-reason/terms')).terms
})
async function submit() {
  const reason = reasons.value.find(r => r.id === reasonId.value)
  if (reason) await props.admit(reason)
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('box-office.live-door.override.title')"
    :description="override ? t('box-office.live-door.override.description', { type: override.ticketType, reason: override.reason ?? '' }) : undefined"
  >
    <template #body>
      <UForm
        class="space-y-4"
        :state="{ reasonId }"
        :validate="() => needs({ reasonId })"
        novalidate
        @submit="submit"
      >
        <UFormField
          name="reasonId"
          :label="t('box-office.live-door.override.reason')"
          required
        >
          <USelect
            v-model="reasonId"
            :items="reasons"
            value-key="id"
            label-key="label"
            size="xl"
          />
        </UFormField>
        <div class="flex justify-end gap-2">
          <UButton
            color="neutral"
            variant="outline"
            size="xl"
            :label="t('core.form.cancel')"
            @click="open = false"
          />
          <UButton
            type="submit"
            size="xl"
            loading-auto
            :label="t('box-office.live-door.override.confirm')"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
