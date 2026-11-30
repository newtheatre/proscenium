<!-- "Allow a seller" on an outlet that is trading with a sell requirement (BAR-23): a manager picks the
     person, who may then sell there until this opening closes. Never oneself; the server says why. -->
<script setup lang="ts">
const props = defineProps<{ outletId: string, outlet: string }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const open = ref(false)
const busy = ref(false)
const person = ref<string | undefined>()
async function allow(picked: { id: string, name: string | null, label: string } | undefined) {
  if (!picked) return
  busy.value = true
  try {
    await $api(`/api/bar/outlets/${props.outletId}/allow` as string, { method: 'POST', body: { accountId: picked.id } })
    toast.add({ title: t('bar.screens.openings.allowed', { name: picked.name ?? picked.label, outlet: props.outlet }), color: 'success' })
    open.value = false
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, description: toRefusal(e).remedy, color: 'error' })
  }
  finally {
    busy.value = false
    person.value = undefined
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('bar.screens.openings.allow-title', { outlet })"
    :description="t('bar.screens.openings.allow-help')"
  >
    <UButton
      color="neutral"
      variant="outline"
      size="sm"
      icon="i-lucide-user-check"
      :label="t('bar.screens.openings.allow')"
    />
    <template #body>
      <UFormField :label="t('bar.screens.openings.allow-who')">
        <PersonPicker
          v-model="person"
          :disabled="busy"
          @picked="allow"
        />
      </UFormField>
    </template>
  </UModal>
</template>
