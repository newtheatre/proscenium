<!-- PP-16, rule W11: a soft warning weighed and acknowledged, with an optional note for whoever looks
     next. It comes back by itself if the shows or the facts behind it change. -->
<script setup lang="ts">
const { t } = useT()
const props = defineProps<{ planId: string, target: { key: string, warning: string, title: string } | null }>()
const emit = defineEmits<{ acknowledged: [] }>()
const open = defineModel<boolean>('open', { required: true })
const { formEl, refusal, submit } = usePlanDialog(open, () => emit('acknowledged'))
const { $api } = useNuxtApp()
const note = ref('')
watch(open, (v) => {
  if (v) {
    note.value = ''
    refusal.value = null
  }
})

function save() {
  const target = props.target!
  return submit(
    () => $api(`/api/programme-planning/plans/${props.planId}/acknowledgements` as string, { method: 'POST', body: { key: target.key, note: note.value.trim() || null } }),
    t('programme-planning.acknowledge.done', { warning: target.warning, title: target.title }),
  )
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('programme-planning.acknowledge.title', { warning: target?.warning ?? '', title: target?.title ?? '' })"
    :description="t('programme-planning.acknowledge.description')"
  >
    <template #body>
      <UForm
        id="programme-planning-acknowledge"
        ref="formEl"
        :state="{ note }"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="note"
          :label="t('programme-planning.acknowledge.note')"
          :help="t('programme-planning.acknowledge.note-help')"
        >
          <UTextarea
            v-model="note"
            :maxlength="300"
            autoresize
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="programme-planning-acknowledge"
        class="ms-auto"
        :loading="formEl?.loading"
        :label="t('programme-planning.acknowledge.save')"
      />
    </template>
  </UModal>
</template>
