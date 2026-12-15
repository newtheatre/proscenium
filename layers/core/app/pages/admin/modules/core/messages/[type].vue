<!-- The message editor (C-31): the subject, body and button words beside a live preview in the brand
     with sample values; the variables the message fills, each insertable; a draft, publishing, a test
     to the writer, going back to the shipped words, and the past versions. Needs core.template.edit. -->
<script setup lang="ts">
import type { TemplateView } from '../../../../../../server/notifications/templates'

const { t } = useT()
const { nameOf } = useModuleWords()
const { confirm } = useConfirm()
const route = useRoute()
const type = computed(() => String(route.params.type))
const { data, status, error, refresh } = await useAPI<TemplateView>(() => `/api/core/messages/${type.value}`, { key: `core:message:${type.value}` })
const trail = computed(() => [{ label: t('core.navigation.messages.label'), to: '/admin/modules/core/messages' }])
const { words, dirty, preview, busy, refusal, save, publish, revert, discard, sendTest, insert, load } = useMessageEditor(data, refresh)
useLeaveGuard(dirty)
const variables = computed(() => Object.keys(data.value?.variables ?? {}))
const state = computed(() => data.value?.draft ? 'draft' : data.value?.inUse ? 'own' : 'shipped')

function insertVariable(name: string) {
  const el = document.getElementById('message-body') as HTMLTextAreaElement | null
  insert(name, el ? { start: el.selectionStart, end: el.selectionEnd } : null)
}
async function goBack() {
  if (await confirm({ verb: t('core.messages.revert'), thing: data.value!.shipped.subject, consequence: t('core.messages.revert-consequence'), button: t('core.messages.revert') })) await revert()
}
function loadVersion(version: TemplateView['versions'][number]) {
  load(version.useShipped ? { subject: data.value!.shipped.subject, body: data.value!.shipped.body, action: data.value!.shipped.action ?? null } : version)
}
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <PageFrame
      v-if="data"
      :title="data.shipped.subject"
      :description="nameOf(data.module)"
      :trail="trail"
      width="full"
      long-title
    >
      <template #status>
        <StatusBadge
          :tone="state === 'draft' ? 'warning' : state === 'own' ? 'info' : 'neutral'"
          :label="t(`core.messages.state.${state}`)"
        />
      </template>
      <div class="grid gap-4 lg:grid-cols-2">
        <PageSection :title="t('core.messages.editor.title')">
          <UForm
            :state="words"
            :validate="() => []"
            class="space-y-4"
            novalidate
            @submit="save"
          >
            <RefusalNotice :refusal="refusal" />
            <UFormField
              name="subject"
              :label="t('core.messages.editor.subject')"
              required
            >
              <UInput
                v-model="words.subject"
                maxlength="200"
              />
            </UFormField>
            <UFormField
              name="body"
              :label="t('core.messages.editor.body')"
              required
            >
              <template #help>
                <MarkdownText
                  :text="t('core.messages.editor.body-help')"
                  inline
                />
              </template>
              <UTextarea
                id="message-body"
                v-model="words.body"
                :rows="14"
                autoresize
              />
            </UFormField>
            <UFormField
              v-if="variables.length"
              name="variables"
              :label="t('core.messages.editor.variables')"
              :help="t('core.messages.editor.variables-help')"
            >
              <div class="flex flex-wrap gap-2">
                <UButton
                  v-for="name in variables"
                  :key="name"
                  :label="`{{ ${name} }}`"
                  color="neutral"
                  variant="outline"
                  size="sm"
                  icon="i-lucide-plus"
                  @click="insertVariable(name)"
                />
              </div>
            </UFormField>
            <UFormField
              name="action"
              :label="t('core.messages.editor.action')"
              :help="t('core.messages.editor.action-help')"
            >
              <UInput
                v-model="words.action"
                :placeholder="data.shipped.action"
                maxlength="60"
              />
            </UFormField>
          </UForm>
          <template #footer>
            <div class="flex flex-wrap justify-end gap-2">
              <UButton
                v-if="data.draft"
                :label="t('core.messages.discard')"
                icon="i-lucide-trash-2"
                variant="ghost"
                color="error"
                class="me-auto"
                :loading="busy === 'discard'"
                @click="discard"
              />
              <UButton
                :label="t('core.messages.test')"
                icon="i-lucide-send"
                variant="outline"
                :loading="busy === 'test'"
                @click="sendTest"
              />
              <UButton
                :label="t('core.messages.save')"
                variant="outline"
                :disabled="!dirty"
                :loading="busy === 'save'"
                @click="save"
              />
              <UButton
                :label="t('core.messages.publish')"
                :disabled="!dirty && !data.draft"
                :loading="busy === 'publish'"
                @click="publish"
              />
            </div>
          </template>
        </PageSection>
        <PageSection :title="t('core.messages.editor.preview')">
          <MessagePreview
            :preview="preview"
            :inbox="data.channels.includes('inbox')"
          />
        </PageSection>
      </div>
      <PageSection
        :title="t('core.messages.versions.title')"
        :description="t('core.messages.versions.description')"
      >
        <MessageVersions
          :versions="data.versions"
          @load="loadVersion"
        />
        <template
          v-if="data.inUse"
          #footer
        >
          <UButton
            :label="t('core.messages.revert')"
            icon="i-lucide-undo-2"
            color="neutral"
            variant="outline"
            :loading="busy === 'shipped'"
            @click="goBack"
          />
        </template>
      </PageSection>
    </PageFrame>
  </DataBoundary>
</template>
