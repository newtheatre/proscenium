<!-- Send feedback (GV-10): a button in the shell's top bar opening a sheet (a bottom sheet on a phone)
     for a kind and the words. The page's path, module and recent failed requests go with them; sending
     shows a toast and leaves the screen exactly as it was, so a live screen is never interrupted. -->
<script setup lang="ts">
import { FEEDBACK_KINDS } from '../../shared/governance'
import type { FeedbackKind, FeedbackShell } from '../../shared/governance'

const props = defineProps<{ shell: FeedbackShell }>()
const open = ref(false)
const form = reactive({ kind: 'bug' as FeedbackKind, body: '' })
const { t, act, refusal, busy, formEl, finish } = useGovernanceDialog(open, () => Object.assign(form, { kind: 'bug', body: '' }))
const { failures } = useRecentFailures()
const route = useRoute()
const phone = useScreenQuery('(max-width: 639px)')
const kinds = FEEDBACK_KINDS.map(value => ({ value, label: t(`governance.feedback-kinds.${value}`), description: t(`governance.feedback-kinds.${value}-help`) }))
const moduleOf = (path: string) => path.split('/').filter(Boolean)[1] ?? null
const validate = () => needs({ body: form.body.trim() })

async function send() {
  const body = { kind: form.kind, body: form.body.trim(), pagePath: route.path, shell: props.shell, module: moduleOf(route.path), recentFailures: [...failures.value] }
  if (!await act('/api/governance/feedback', { method: 'POST', body }, formEl.value)) return
  finish(t('governance.feedback-form.sent'))
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :side="phone ? 'bottom' : 'right'"
    :title="t('governance.feedback-form.title')"
    :description="t('governance.feedback-form.description')"
  >
    <IconButton
      icon="i-lucide-message-square-warning"
      :label="t('governance.feedback-form.open')"
    />
    <template #body>
      <UForm
        id="governance-feedback-form"
        ref="formEl"
        class="space-y-4"
        :state="form"
        :validate="validate"
        novalidate
        @submit="send"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="kind"
          :label="t('governance.feedback-form.kind')"
        >
          <URadioGroup
            v-model="form.kind"
            :items="kinds"
          />
        </UFormField>
        <UFormField
          name="body"
          :label="t('governance.feedback-form.body')"
          :help="t('governance.feedback-form.body-help')"
          required
        >
          <UTextarea
            v-model="form.body"
            :rows="5"
            :maxlength="4000"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <GovernanceDialogFooter
        form="governance-feedback-form"
        :busy="busy"
        :label="t('governance.feedback-form.send')"
        @cancel="open = false"
      />
    </template>
  </USlideover>
</template>
