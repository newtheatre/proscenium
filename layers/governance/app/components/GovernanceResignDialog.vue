<!-- Resign a post (GV-03.3): the holder's own act, from today or a later last day. -->
<script setup lang="ts">
import type { MyTerm } from '../../shared/governance'

const props = defineProps<{ term: MyTerm | null }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [] }>()
const form = reactive({ endedOn: '' })
const { t, act, refusal, busy, formEl, finish } = useGovernanceDialog(open, () => Object.assign(form, { endedOn: '' }))

async function save() {
  if (!props.term) return
  const body = form.endedOn ? { endedOn: form.endedOn } : {}
  if (!await act(`/api/governance/terms/${encodeURIComponent(props.term.id)}/resign`, { method: 'POST', body }, formEl.value)) return
  finish(t('governance.resign-form.done', { post: props.term.postName }))
  emit('saved')
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('governance.resign-form.title', { post: term?.postName ?? '' })"
  >
    <template #body>
      <UForm
        id="governance-resign-form"
        ref="formEl"
        class="space-y-4"
        :state="form"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <p>{{ t('governance.resign-form.explain') }}</p>
        <UFormField
          name="endedOn"
          :label="t('governance.end-form.last-day')"
          :help="t('governance.resign-form.last-day-help')"
        >
          <FieldDate
            v-model="form.endedOn"
            :max="term?.lastDay ?? undefined"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <GovernanceDialogFooter
        form="governance-resign-form"
        :busy="busy"
        :label="t('governance.resign-form.resign')"
        danger
        @cancel="open = false"
      />
    </template>
  </UModal>
</template>
