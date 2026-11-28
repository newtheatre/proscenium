<!-- The offer to make another module's record bookable (SP-49), reached from that record's page
     with ?origin=type:id. Once made, it opens the new bookable. -->
<script setup lang="ts">
interface Origin { id: string, name: string, usable: boolean }

const props = defineProps<{ origin: string }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()

const parts = computed(() => {
  const at = props.origin.lastIndexOf(':')
  return { type: props.origin.slice(0, at), id: props.origin.slice(at + 1) }
})
const { data, error } = await useAPI<{ origin: Origin, bookable: { id: string, state: string } | null }>('/api/spaces/origins', { query: parts, key: `spaces:origin:${props.origin}` })
const note = ref('')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)

async function make() {
  refusal.value = null
  try {
    const made = await $api<{ bookableId: string }>('/api/spaces/bookables', { method: 'POST', body: { origin: parts.value, approvalNote: note.value.trim() || null } })
    toast.add({ title: t('spaces.origin.made', { name: data.value!.origin.name }), color: 'success' })
    await navigateTo(`/admin/modules/spaces/bookables/${made.bookableId}`)
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
</script>

<template>
  <PageSection
    v-if="data && !data.bookable"
    :title="t('spaces.origin.offer.title', { name: data.origin.name })"
    :description="t('spaces.origin.offer.description')"
  >
    <div class="space-y-4">
      <RefusalNotice :refusal="refusal" />
      <UFormField
        :label="t('spaces.bookables.approval-note')"
        :help="t('spaces.bookables.approval-note-help')"
      >
        <UTextarea
          v-model="note"
          maxlength="500"
          :rows="2"
        />
      </UFormField>
      <UButton
        :label="t('spaces.origin.offer.action')"
        icon="i-lucide-plus"
        :disabled="!data.origin.usable"
        loading-auto
        @click="make"
      />
    </div>
  </PageSection>
  <RefusalNotice
    v-else-if="error"
    :refusal="toRefusal(error)"
  />
</template>
