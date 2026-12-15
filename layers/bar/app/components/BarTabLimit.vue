<!-- Raising a floating bar tab's limit (S17, BAR-26): only upwards, never by the person who opened it. -->
<script setup lang="ts">
const props = defineProps<{ tabId: string, totalMinor: number, limitMinor: number }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ done: [] }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { money } = await useMoney()
const toast = useToast()
const form = reactive<{ limitMinor: number | null }>({ limitMinor: null })
const { formEl, refusal, submit } = useDialogSave(open, () => { form.limitMinor = null })
const saving = ref(false)

async function raise() {
  saving.value = true
  await submit(async (key) => {
    await $api(`/api/bar/tabs/${props.tabId}/limit` as string, { method: 'POST', headers: { 'idempotency-key': key }, body: { limitMinor: form.limitMinor } })
    toast.add({ title: t('bar.screens.tab.limit.done', { limit: money(form.limitMinor ?? 0) }), color: 'success' })
    emit('done')
  })
  saving.value = false
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('bar.screens.tab.limit.title')"
    :description="t('bar.screens.tab.limit.help', { total: money(totalMinor), limit: money(limitMinor) })"
  >
    <template #body>
      <UForm
        id="bar-tab-limit"
        ref="formEl"
        :state="form"
        :validate="() => needs({ limitMinor: form.limitMinor })"
        class="space-y-4"
        novalidate
        @submit="raise"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          :label="t('bar.screens.tab.limit.label')"
          name="limitMinor"
          required
        >
          <FieldMoney v-model="form.limitMinor" />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="bar-tab-limit"
        :loading="saving"
        :label="t('bar.screens.tab.limit.button')"
      />
    </template>
  </UModal>
</template>
