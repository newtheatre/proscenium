<!-- Notes for trainers on a course: how to run it, for its managers and trainers only. A manager edits
     them here; on the register (M8) they sit folded above the people, one tap from the session. -->
<script setup lang="ts">
const props = defineProps<{ courseId: string, folded?: boolean }>()
const { t } = useT()
const act = useTrainingAct()
const toast = useToast()
const { toRefusal } = useRefusal()
const { data, refresh } = useAPI<{ notes: string | null, edit: boolean }>(() => `/api/training/courses/${encodeURIComponent(props.courseId)}/notes`, { key: `training:course-notes:${props.courseId}`, lazy: true, server: false })

const editing = ref(false)
const draft = ref('')
const saving = ref(false)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const open = ref(!props.folded)
watch(editing, (now) => {
  if (!now) return
  draft.value = data.value?.notes ?? ''
  refusal.value = null
})

async function save() {
  saving.value = true
  refusal.value = null
  try {
    await act(`/api/training/courses/${encodeURIComponent(props.courseId)}/notes`, { method: 'PUT', body: { notes: draft.value.trim() || null } })
    toast.add({ title: t('training.trainer-notes.saved'), color: 'success' })
    editing.value = false
    await refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <div v-if="data && (data.notes || data.edit)">
    <UCollapsible
      v-if="folded"
      v-model:open="open"
    >
      <UButton
        color="neutral"
        variant="outline"
        block
        icon="i-lucide-notebook-pen"
        trailing-icon="i-lucide-chevron-down"
        :label="t('training.trainer-notes.title')"
      />
      <template #content>
        <MarkdownText
          class="pt-4"
          :text="data.notes"
        />
      </template>
    </UCollapsible>
    <PageSection
      v-else
      :title="t('training.trainer-notes.title')"
      :description="t('training.trainer-notes.description')"
    >
      <template
        v-if="data.edit"
        #actions
      >
        <UButton
          color="neutral"
          variant="outline"
          icon="i-lucide-pencil"
          :label="t(data.notes ? 'training.trainer-notes.edit' : 'training.trainer-notes.add')"
          @click="editing = true"
        />
      </template>
      <MarkdownText
        v-if="data.notes"
        :text="data.notes"
      />
      <EmptyState
        v-else
        icon="i-lucide-notebook-pen"
        :title="t('training.trainer-notes.empty.title')"
        :description="t('training.trainer-notes.empty.description')"
      />
    </PageSection>
    <UModal
      v-model:open="editing"
      :title="t('training.trainer-notes.title')"
      :ui="{ content: 'sm:max-w-3xl' }"
    >
      <template #body>
        <UForm
          id="training-trainer-notes-form"
          class="space-y-4"
          :state="{ notes: draft }"
          novalidate
          @submit="save"
        >
          <RefusalNotice :refusal="refusal" />
          <UFormField
            name="notes"
            :label="t('training.trainer-notes.field')"
            :help="t('training.trainer-notes.help')"
          >
            <UTextarea
              v-model="draft"
              :rows="16"
              maxlength="20000"
              autoresize
            />
          </UFormField>
        </UForm>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton
            color="neutral"
            variant="ghost"
            :label="t('training.trainer-notes.cancel')"
            @click="editing = false"
          />
          <UButton
            type="submit"
            form="training-trainer-notes-form"
            :loading="saving"
            :label="t('training.trainer-notes.save')"
          />
        </div>
      </template>
    </UModal>
  </div>
</template>
