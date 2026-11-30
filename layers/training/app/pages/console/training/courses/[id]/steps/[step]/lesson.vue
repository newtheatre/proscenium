<!-- K10 Lesson editor (training-records part 5; TR-39): a lesson's sections in a sortable list, each
     changed in a dialogue, with the chosen section previewed at phone width. Nothing is saved until
     "Save"; a published version's lesson is shown but cannot change. Publishing stays on the course. -->
<script setup lang="ts">
import { newSection, previewOf, useLessonEditor, type SectionDraft } from '../../../../../../../composables/useLessonEditor'

definePageMeta({ layout: 'console' })

const { t } = useT()
const route = useRoute()
const id = computed(() => String(route.params.id))
const stepId = computed(() => String(route.params.step))
const coursePath = computed(() => `/console/training/courses/${encodeURIComponent(id.value)}`)
const { lesson, drafts, refusal, saving, editing, previewing, preview, images, imageAdded, videos, upload, removeNow, put, move, menu, save } = useLessonEditor(id, stepId)
useVideoFrames(['stream'])
const { data, status, error, refresh } = lesson
await lesson
const MAX_SECTIONS = 30 // not-policy: the schema's limit (part 2)
const trail = computed(() => [
  { label: t('training.navigation.courses.label'), to: '/console/training/courses' },
  { label: data.value?.course.title ?? '', to: coursePath.value },
  { label: t('training.course-record.tab.steps'), to: `${coursePath.value}/steps` },
])

function done(section: SectionDraft) {
  put(section)
  previewing.value = section.key
  editing.value = null
}
// VD8: an uploaded video can be deleted at once, from a published version's lesson too.
const deleting = (d: SectionDraft) => d.videoId && videos.value[d.videoId]?.status !== 'deleted'
  ? [{ label: t('training.video-delete.action'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => removeNow(d.videoId!, d.title) }]
  : []
const previewItem = (d: SectionDraft) => ({ label: t('training.lesson-editor.preview'), icon: 'i-lucide-smartphone', onSelect: () => { previewing.value = d.key } })
const rowActions = (d: SectionDraft, i: number) => menu(i, [
  { label: t('training.lesson-editor.edit'), icon: 'i-lucide-pencil', onSelect: () => { editing.value = d } },
  previewItem(d),
  ...deleting(d),
])
const videoNote = (d: SectionDraft) => d.videoId ? t(`training.lesson-editor.video-upload.row.${videos.value[d.videoId]?.status ?? 'processing'}`) : d.videoUrl.trim() ? t('training.lesson-editor.has-video') : null
const describe = (d: SectionDraft) => [t(`training.section-kinds.${d.kind}`), videoNote(d), d.changed ? t('training.lesson-editor.marked-changed') : null].filter(Boolean).join(' · ')
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: d }">
      <PageFrame
        :title="t('training.lesson-editor.page', { title: d.step.title })"
        :trail="trail"
      >
        <template #primary>
          <UButton
            v-if="d.editable"
            icon="i-lucide-save"
            :loading="saving"
            :disabled="!drafts.length"
            :label="t('training.lesson-editor.save')"
            @click="save()"
          />
        </template>
        <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
          <div class="space-y-4">
            <UAlert
              v-if="!d.editable"
              color="neutral"
              variant="subtle"
              icon="i-lucide-lock"
              :title="t('training.lesson-editor.frozen')"
            />
            <RefusalNotice :refusal="refusal" />
            <SortableList
              v-if="drafts.length"
              :label="t('training.lesson-editor.sections')"
              @reorder="m => d.editable && move(m.from, m.to)"
            >
              <SortableRow
                v-for="(s, i) in drafts"
                :id="s.key"
                :key="s.key"
                :index="i"
                :name="`${i + 1}. ${s.title}`"
                :description="describe(s)"
              >
                <template
                  v-if="d.editable"
                  #leading
                >
                  <IconButton
                    :data-drag-handle="s.key"
                    icon="i-lucide-grip-vertical"
                    size="sm"
                    class="cursor-grab touch-none"
                    :label="t('training.lesson-editor.handle', { title: s.title })"
                  />
                </template>
                <RowActions
                  v-if="d.editable"
                  :label="t('training.lesson-editor.actions', { title: s.title })"
                  :items="rowActions(s, i)"
                />
                <RowActions
                  v-else-if="deleting(s).length"
                  :label="t('training.lesson-editor.actions', { title: s.title })"
                  :items="[previewItem(s), ...deleting(s)]"
                />
                <IconButton
                  v-else
                  icon="i-lucide-smartphone"
                  :label="t('training.lesson-editor.preview-named', { title: s.title })"
                  @click="previewing = s.key"
                />
              </SortableRow>
            </SortableList>
            <EmptyState
              v-else
              icon="i-lucide-monitor-play"
              :title="t('training.lesson-editor.none.title')"
              :description="t('training.lesson-editor.none.description')"
            />
            <UButton
              v-if="d.editable && drafts.length < MAX_SECTIONS"
              color="neutral"
              variant="outline"
              icon="i-lucide-plus"
              :label="t('training.lesson-editor.add')"
              @click="editing = newSection()"
            />
          </div>
          <PageSection
            v-if="preview"
            :title="t('training.lesson-editor.phone-preview')"
            :description="preview.title"
          >
            <div class="mx-auto w-full max-w-[390px] rounded-xl border border-default p-4">
              <h2 class="mb-4 text-xl font-semibold text-highlighted">
                {{ preview.title }}
              </h2>
              <TrainingLessonSection
                :section="previewOf(preview)"
                :images="images"
                :videos="videos"
              />
            </div>
          </PageSection>
        </div>
        <TrainingSectionDialog
          :section="editing"
          :course-id="id"
          :uploads="d.uploads"
          :videos="videos"
          :send="upload"
          @image="imageAdded"
          @done="done"
          @close="editing = null"
        />
      </PageFrame>
    </template>
  </DataBoundary>
</template>
