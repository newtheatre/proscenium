<!-- Marking a task not needed (PD-15): a reason is required, and the task shows struck through. -->
<script setup lang="ts">
import type { TaskRow } from '../../shared/productions'

const props = defineProps<{ productionId: string, task: TaskRow | null }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [task: TaskRow] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const formEl = useFormRef('formEl')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const form = reactive({ reason: '' })

watch(open, (now) => {
  if (!now) return
  refusal.value = null
  form.reason = ''
})

async function save() {
  const x = props.task
  if (!x) return
  refusal.value = null
  try {
    await $api(`/api/productions/${encodeURIComponent(props.productionId)}/tasks/${x.id}/tick` as string, { method: 'POST', body: { to: 'not-needed', reason: form.reason.trim() } })
    open.value = false
    emit('saved', x)
  }
  catch (e) {
    refusal.value = toRefusal(e)
    formEl.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="task ? t('productions.tasks.not-needed-title', { title: task.title }) : ''"
  >
    <template #body>
      <UForm
        id="productions-not-needed"
        ref="formEl"
        :state="form"
        :validate="() => needs({ reason: form.reason.trim() })"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="reason"
          :label="t('productions.tasks.reason')"
          required
        >
          <UInput
            v-model="form.reason"
            maxlength="200"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="productions-not-needed"
        :label="t('productions.tasks.not-needed')"
        :loading="formEl?.loading"
      />
    </template>
  </UModal>
</template>
