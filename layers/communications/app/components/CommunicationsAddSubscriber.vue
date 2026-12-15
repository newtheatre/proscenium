<!-- Add a person (COM-10, S8): chosen with the person picker, never typed. An open audience list asks
     how they gave their consent, which is kept as evidence; staff never put back someone who left. -->
<script setup lang="ts">
import type { ListDetail } from '../../shared/views'

const props = defineProps<{ list: ListDetail }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ added: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const toast = useToast()
const form = ref<{ accountId: string | undefined, name: string, statement: string }>({ accountId: undefined, name: '', statement: '' })
const formEl = useFormRef('formEl')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const asksStatement = computed(() => props.list.side === 'audience' && props.list.joinMode === 'open')
let idempotency = ''
watch(open, (now) => {
  if (!now) return
  form.value = { accountId: undefined, name: '', statement: '' }
  refusal.value = null
  idempotency = crypto.randomUUID()
})

async function add() {
  refusal.value = null
  try {
    const { moved } = await $api<{ moved: boolean }>(`/api/communications/lists/${props.list.id}/subscribers`, {
      method: 'POST',
      headers: { 'idempotency-key': idempotency },
      body: { accountId: form.value.accountId, statement: form.value.statement.trim() || null },
    })
    open.value = false
    toast.add({ title: t(moved ? 'communications.subscribers.added' : 'communications.subscribers.already', { name: form.value.name, list: props.list.name }), color: moved ? 'success' : 'neutral' })
    emit('added')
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
    :title="t('communications.subscribers.add')"
  >
    <template #body>
      <UForm
        id="communications-add-subscriber"
        ref="formEl"
        :state="form"
        :validate="() => needs({ accountId: form.accountId, ...(asksStatement ? { statement: form.statement } : {}) })"
        class="space-y-4"
        novalidate
        @submit="add"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="accountId"
          :label="t('communications.subscribers.person')"
          required
        >
          <PersonPicker
            v-model="form.accountId"
            @picked="form.name = $event?.name ?? $event?.label ?? ''"
          />
        </UFormField>
        <UFormField
          v-if="asksStatement"
          name="statement"
          :label="t('communications.subscribers.statement')"
          :help="t('communications.subscribers.statement-help')"
          required
        >
          <UTextarea
            v-model="form.statement"
            :rows="3"
            :maxlength="500"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="communications-add-subscriber"
        :loading="formEl?.loading"
        :label="t('communications.subscribers.add')"
      />
    </template>
  </UModal>
</template>
