<!-- The window that moves one response, or several, to another stage: a warning from the reviewing,
     what the move's actions would do, the reason a decision keeps and the note sent with it. -->
<script setup lang="ts">
import type { FormsMove } from '../composables/useFormsResponse'
import type { FormsMoveDone, FormsMoveTarget } from '../composables/useFormsMove'

const props = defineProps<{ formId: string, target: FormsMoveTarget | null }>()
const moving = defineModel<FormsMove | null>('move', { required: true })
const emit = defineEmits<{ done: [done: FormsMoveDone] }>()
const { t } = useT()
const { note, reason, reasonError, previews, warning, submit } = useFormsMove(() => props.formId, moving, () => props.target)
const open = computed({ get: () => !!moving.value, set: (v: boolean) => { if (!v) moving.value = null } })
const count = computed(() => props.target && 'many' in props.target ? props.target.many.length : 0)
async function send() {
  const done = await submit()
  if (done) emit('done', done)
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="moving?.label"
    :description="moving ? count ? t('forms.screens.responses.move-help-many', { count, stage: moving.to }) : t('forms.screens.responses.move-help', { stage: moving.to }) : undefined"
  >
    <template #body>
      <UAlert
        v-if="warning"
        class="mb-4"
        color="warning"
        variant="subtle"
        icon="i-lucide-triangle-alert"
        :title="warning"
        :description="t('forms.screens.review.warn-help')"
      />
      <section
        v-for="preview in previews"
        :key="preview.action"
        class="mb-4 space-y-2 rounded-md border border-default p-3 text-sm"
      >
        <h3 class="font-medium">
          {{ t('forms.screens.actions.preview', { action: t(preview.label) }) }}
        </h3>
        <UAlert
          v-if="preview.skipped || preview.blocked"
          color="warning"
          variant="subtle"
          icon="i-lucide-triangle-alert"
          :title="t('forms.screens.actions.preview-blocked')"
          :description="preview.blocked ? phrase(preview.blocked) : t('forms.screens.actions.skipped-slot')"
        />
        <template v-else>
          <dl
            v-if="preview.lines?.length"
            class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1"
          >
            <template
              v-for="line in preview.lines"
              :key="line.label"
            >
              <dt class="text-muted">
                {{ phrase(line.label) }}
              </dt>
              <dd>{{ line.value }}</dd>
            </template>
          </dl>
          <UAlert
            v-for="w in preview.warnings ?? []"
            :key="w"
            color="warning"
            variant="subtle"
            icon="i-lucide-triangle-alert"
            :title="phrase(w)"
          />
        </template>
      </section>
      <UFormField
        v-if="moving?.decision"
        class="mb-4"
        :label="t('forms.screens.responses.reason')"
        :help="t('forms.screens.responses.reason-help')"
        :hint="moving.needsReason ? undefined : t('forms.screens.details.optional')"
        :error="reasonError"
      >
        <UTextarea
          v-model="reason"
          :rows="3"
          autoresize
        />
      </UFormField>
      <UFormField
        :label="t('forms.screens.responses.note')"
        :help="t(moving?.toKind === 'returned' ? 'forms.screens.responses.note-help' : 'forms.screens.responses.note-help-plain')"
        :hint="t('forms.screens.details.optional')"
      >
        <UTextarea
          v-model="note"
          :rows="4"
          autoresize
        />
      </UFormField>
    </template>
    <template #footer>
      <UButton
        :label="t('forms.screens.publish.cancel')"
        color="neutral"
        variant="ghost"
        @click="moving = null"
      />
      <UButton
        :label="moving?.label"
        loading-auto
        @click="send"
      />
    </template>
  </UModal>
</template>
