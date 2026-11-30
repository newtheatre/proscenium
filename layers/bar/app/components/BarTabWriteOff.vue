<!-- Writing a bar tab off (S17, BAR-26): a reason from the list, and the consequence in words before
     the button, which names the amount. The server refuses the person who opened the tab or holds it. -->
<script setup lang="ts">
const props = defineProps<{ tabId: string, totalMinor: number }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ done: [] }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { money } = await useMoney()
const toast = useToast()
const { data: reasons } = await useAPI<{ terms: { id: string, label: string }[] }>('/api/core/vocabularies/bar.write-off-reason/terms', { key: 'bar:write-off-reasons', default: () => ({ terms: [] }) })
const reasonItems = computed(() => (reasons.value?.terms ?? []).map(r => ({ value: r.id, label: r.label })))
const form = reactive<{ reasonTermId: string | undefined }>({ reasonTermId: undefined })
const { formEl, refusal, submit } = useDialogSave(open, () => { form.reasonTermId = undefined })
const saving = ref(false)

async function writeOff() {
  saving.value = true
  await submit(async (key) => {
    await $api(`/api/bar/tabs/${props.tabId}/write-off` as string, { method: 'POST', headers: { 'idempotency-key': key }, body: { reasonTermId: form.reasonTermId, expectedTotalMinor: props.totalMinor } })
    toast.add({ title: t('bar.screens.tab.write-off.done', { amount: money(props.totalMinor) }), color: 'success' })
    emit('done')
  })
  saving.value = false
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('bar.screens.tab.write-off.title')"
    :description="t('bar.screens.tab.write-off.help', { amount: money(totalMinor) })"
  >
    <template #body>
      <UForm
        id="bar-tab-write-off"
        ref="formEl"
        :state="form"
        :validate="() => needs({ reasonTermId: form.reasonTermId })"
        class="space-y-4"
        novalidate
        @submit="writeOff"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          :label="t('bar.screens.tab.write-off.reason')"
          name="reasonTermId"
          required
        >
          <USelectMenu
            v-model="form.reasonTermId"
            :items="reasonItems"
            value-key="value"
            :placeholder="t('bar.screens.tab.write-off.choose')"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="bar-tab-write-off"
        color="error"
        :loading="saving"
        :label="t('bar.screens.tab.write-off.button', { amount: money(totalMinor) })"
      />
    </template>
  </UModal>
</template>
