<!-- S2 while draft (COM-12): the subject, preheader and body on one side, core's own preview on the
     other, and the content checks between, each failure linking to the field it is about. -->
<script setup lang="ts">
import type { CampaignView } from '../../shared/views'
import type { NoticeWords } from '../composables/useNoticeEditor'

const props = defineProps<{ campaign: CampaignView }>()
const emit = defineEmits<{ send: [], saved: [], remove: [] }>()
const { t } = useT()
const campaign = computed(() => props.campaign)
const { words, dirty, preview, saving, testing, refusal, save, sendTest, addImage } = useNoticeEditor(campaign, async () => emit('saved'))
const formEl = useFormRef('formEl')
const addingImage = ref(false)
useLeaveGuard(dirty)

// Content problems follow the typing; the rest (reason, source) are the server's for what is saved.
const FIELD_OF: Record<string, keyof NoticeWords | null> = { 'subject': 'subject', 'body': 'body', 'unknown-field': 'body', 'fallback': 'body', 'unknown-block': 'body', 'image': 'body', 'reason': null, 'source-unavailable': null, 'source-not-for-notices': null }
const problems = computed(() => [...new Set([...(preview.value?.problems ?? []), ...props.campaign.problems.filter(p => !FIELD_OF[p])])])
const focus = (problem: string) => {
  const field = FIELD_OF[problem]
  if (field) document.getElementById(`notice-${field}`)?.focus()
}
// Continue can be pressed with problems left: it goes to the first, or to the strip that names it.
async function next() {
  const first = problems.value[0]
  if (first) return FIELD_OF[first] ? focus(first) : document.querySelector<HTMLElement>('#notice-checks button')?.focus()
  if (dirty.value && !await save()) return
  emit('send')
}
</script>

<template>
  <div class="grid gap-4 lg:grid-cols-2">
    <PageSection :title="t('communications.editor.message')">
      <UForm
        ref="formEl"
        :state="words"
        :validate="() => []"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="subject"
          :label="t('communications.editor.subject')"
          required
        >
          <UInput
            id="notice-subject"
            v-model="words.subject"
            maxlength="150"
          />
        </UFormField>
        <UFormField
          name="preheader"
          :label="t('communications.editor.preheader')"
          :help="t('communications.editor.preheader-help')"
        >
          <UInput
            id="notice-preheader"
            v-model="words.preheader"
            maxlength="150"
          />
        </UFormField>
        <UFormField
          name="body"
          :label="t('communications.editor.body')"
          required
        >
          <template #help>
            <MarkdownText
              :text="t('communications.editor.body-help')"
              inline
            />
          </template>
          <UTextarea
            id="notice-body"
            v-model="words.body"
            :rows="14"
            autoresize
          />
        </UFormField>
        <UButton
          :label="t('core.image-line.title')"
          icon="i-lucide-image-plus"
          variant="outline"
          size="sm"
          @click="addingImage = true"
        />
        <CommunicationsNoticeChecks
          :problems="problems"
          :checked="preview !== null"
          @focus="focus"
        />
      </UForm>
      <template #footer>
        <div class="flex flex-wrap justify-end gap-2">
          <UButton
            v-if="campaign.scheduledFor === null"
            :label="t('communications.editor.delete')"
            icon="i-lucide-trash-2"
            variant="ghost"
            color="error"
            class="me-auto"
            @click="emit('remove')"
          />
          <UButton
            :label="t('communications.editor.test')"
            icon="i-lucide-send"
            variant="outline"
            :loading="testing"
            @click="sendTest"
          />
          <UButton
            :label="t('communications.editor.save')"
            variant="outline"
            :disabled="!dirty"
            :loading="saving"
            @click="save"
          />
          <UButton
            :label="t('communications.editor.continue')"
            trailing-icon="i-lucide-arrow-right"
            :disabled="preview === null"
            @click="next"
          />
        </div>
      </template>
    </PageSection>
    <ImageLineDialog
      v-model:open="addingImage"
      file-slot="communications.campaign-image"
      :owner="campaign.id"
      :endpoint="`/api/communications/campaigns/${campaign.id}/images`"
      :help="t('communications.image.help')"
      :alt-help="t('communications.image.alt-help')"
      @added="addImage"
    />
    <PageSection :title="t('communications.editor.preview')">
      <MessagePreview
        :preview="preview"
        :inbox="campaign.side === 'members'"
      />
    </PageSection>
  </div>
</template>
