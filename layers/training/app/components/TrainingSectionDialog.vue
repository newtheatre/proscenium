<!-- One section in K10's lesson editor: text or a practice, its title, its text in Markdown, a video's
     address with its caption note, or the practice scenario. A copied section can be marked as changed. -->
<script setup lang="ts">
import { SECTION_KINDS } from '../../shared/states'
import type { SectionDraft } from '../composables/useLessonEditor'

const props = defineProps<{ section: SectionDraft | null, courseId: string }>()
const emit = defineEmits<{ done: [section: SectionDraft], close: [], image: [image: { fileId: string, alt: string }] }>()
const { t } = useT()
const { data: practice } = usePracticeList()
const form = ref<SectionDraft | null>(null)
watch(() => props.section, (s) => { form.value = s ? structuredClone(toRaw(s)) : null }, { immediate: true })
// The fields are drawn only while there is a form, so they edit it through this.
const draft = computed(() => form.value!)
const kinds = SECTION_KINDS.map(value => ({ value, label: t(`training.section-kinds.${value}`) }))
const addingImage = ref(false)
function imageAdded(line: string, image: { fileId: string, alt: string }) {
  draft.value.body = `${draft.value.body.trimEnd()}\n\n${line}\n`.trimStart()
  emit('image', image)
}
const scenarios = computed(() => (practice.value?.enabled ? practice.value.scenarios : []).map(s => ({ value: s.id, label: t(s.label) })))

function validate() {
  const f = form.value
  if (!f) return []
  const errors = needs({ title: f.title.trim(), ...(f.kind === 'practice' ? { scenarioId: f.scenarioId } : {}) })
  const url = f.videoUrl.trim()
  if (url && (!URL.canParse(url) || !url.startsWith('https://'))) errors.push({ name: 'videoUrl', message: t('training.lesson-editor.video-invalid') })
  return errors
}
</script>

<template>
  <UModal
    :open="!!form"
    :title="t(section?.id ? 'training.lesson-editor.edit' : 'training.lesson-editor.add')"
    @update:open="v => { if (!v) emit('close') }"
  >
    <template #body>
      <UForm
        v-if="form"
        id="training-section-form"
        class="space-y-4"
        :state="form"
        :validate="validate"
        novalidate
        @submit="emit('done', form)"
      >
        <UFormField
          name="kind"
          :label="t('training.lesson-editor.kind')"
          required
        >
          <USelect
            v-model="draft.kind"
            :items="kinds"
          />
        </UFormField>
        <UFormField
          name="title"
          :label="t('training.lesson-editor.title')"
          required
        >
          <UInput
            v-model="draft.title"
            maxlength="120"
          />
        </UFormField>
        <UFormField
          v-if="draft.kind === 'practice'"
          name="scenarioId"
          :label="t('training.lesson-editor.scenario')"
          :help="scenarios.length ? t('training.lesson-editor.scenario-help') : t('training.lesson-editor.no-scenarios')"
          required
        >
          <USelectMenu
            v-model="draft.scenarioId"
            :items="scenarios"
            value-key="value"
            :disabled="!scenarios.length"
          />
        </UFormField>
        <UFormField
          name="body"
          :label="t('training.lesson-editor.body')"
          :help="t('training.lesson-editor.body-help')"
        >
          <UTextarea
            v-model="draft.body"
            :rows="8"
            autoresize
            maxlength="20000"
          />
        </UFormField>
        <UButton
          :label="t('core.image-line.title')"
          icon="i-lucide-image-plus"
          variant="outline"
          @click="addingImage = true"
        />
        <ImageLineDialog
          v-model:open="addingImage"
          file-slot="training.lesson-media"
          :owner="courseId"
          :endpoint="`/api/training/courses/${encodeURIComponent(courseId)}/images`"
          :help="t('training.lesson-editor.image-help')"
          :alt-help="t('training.lesson-editor.image-alt-help')"
          @added="imageAdded"
        />
        <UFormField
          name="videoUrl"
          :label="t('training.lesson-editor.video')"
          :help="t('training.lesson-editor.video-help')"
        >
          <UInput
            v-model="draft.videoUrl"
            type="url"
            inputmode="url"
            placeholder="https://"
          />
        </UFormField>
        <UFormField
          v-if="draft.videoUrl.trim()"
          name="videoCaptionNote"
          :label="t('training.lesson-editor.caption-note')"
          :help="t('training.lesson-editor.caption-note-help')"
        >
          <UInput
            v-model="draft.videoCaptionNote"
            maxlength="200"
          />
        </UFormField>
        <UCheckbox
          v-if="draft.carried"
          v-model="draft.changed"
          :label="t('training.lesson-editor.changed')"
          :description="t('training.lesson-editor.changed-help')"
        />
      </UForm>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="ghost"
          :label="t('training.course-form.cancel')"
          @click="emit('close')"
        />
        <UButton
          type="submit"
          form="training-section-form"
          :label="t('training.step-editor.keep')"
        />
      </div>
    </template>
  </UModal>
</template>
