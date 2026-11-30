// K10's drafts (TR-39, O5): a lesson's sections kept here, in order, until "Save" sends them all.
// A section copied from an earlier version can be marked as changed, so people reach it again.
import type { LessonDraftView, Section } from '../../server/lessons'
import type { LessonImages } from '../../server/lesson-images'

export interface SectionDraft {
  key: string
  id?: string
  kind: Section['kind']
  title: string
  body: string
  videoUrl: string
  /** An uploaded video (VD1), in place of videoUrl. */
  videoId: string | null
  videoCaptionNote: string
  scenarioId: string | undefined
  carried: boolean
  changed: boolean
}

let made = 0
export const newSection = (): SectionDraft => ({ key: `new-${++made}`, kind: 'content', title: '', body: '', videoUrl: '', videoId: null, videoCaptionNote: '', scenarioId: undefined, carried: false, changed: false })

const draftOf = (x: LessonDraftView['sections'][number]): SectionDraft => ({
  key: x.id, id: x.id, kind: x.kind, title: x.title, body: x.body ?? '', videoUrl: x.videoUrl ?? '', videoId: x.videoId, videoCaptionNote: x.videoCaptionNote ?? '',
  scenarioId: x.scenarioId ?? undefined, carried: x.carried, changed: false,
})

const text = (v: string) => v.trim() || null
/** What the sections route is sent for one draft. */
export const sectionBody = (d: SectionDraft) => ({
  id: d.id, kind: d.kind, title: d.title.trim(), body: text(d.body), videoUrl: d.videoId ? null : text(d.videoUrl), videoId: d.videoId, videoCaptionNote: text(d.videoCaptionNote),
  scenarioId: d.kind === 'practice' ? d.scenarioId : null, changed: d.changed || undefined,
})

/** The shape a section's preview takes, from a draft that has not been saved. */
export const previewOf = (d: SectionDraft): Section => ({
  id: d.key, stepId: '', position: 0, kind: d.kind, title: d.title, body: text(d.body), videoUrl: d.videoId ? null : text(d.videoUrl), videoId: d.videoId, videoCaptionNote: text(d.videoCaptionNote),
  scenarioId: d.kind === 'practice' ? d.scenarioId ?? null : null, carriesSectionId: null,
})

export function useLessonEditor(courseId: MaybeRefOrGetter<string>, stepId: MaybeRefOrGetter<string>) {
  const { t } = useT()
  const act = useTrainingAct()
  const toast = useToast()
  const { toRefusal } = useRefusal()
  const path = computed(() => `/api/training/courses/${encodeURIComponent(toValue(courseId))}/steps/${encodeURIComponent(toValue(stepId))}/sections`)
  const lesson = useAPI<LessonDraftView>(() => path.value, { key: `training:lesson-editor:${toValue(stepId)}` })
  const { drafts, put, move, remove, menu } = useDraftList<SectionDraft>()
  watch(() => lesson.data.value, (v) => { if (v) drafts.value = v.sections.map(draftOf) }, { immediate: true })
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
  const saving = ref(false)
  const editing = ref<SectionDraft | null>(null)
  const previewing = ref<string | null>(null)
  const preview = computed(() => drafts.value.find(d => d.key === previewing.value) ?? drafts.value[0])
  // Images added since the lesson was read, so the preview shows them before "Save".
  const added = ref<LessonImages>({})
  const images = computed<LessonImages>(() => ({ ...lesson.data.value?.images, ...added.value }))
  const imageAdded = (image: { fileId: string, alt: string }) => { added.value = { ...added.value, [image.fileId]: { url: `/files/${image.fileId}`, alt: image.alt } } }
  const { videos, upload, removeNow } = useLessonVideos(courseId, () => drafts.value.map(d => d.videoId), () => lesson.data.value?.videos)

  async function save(): Promise<boolean> {
    refusal.value = null
    saving.value = true
    try {
      await act(path.value, { method: 'PUT', body: { sections: drafts.value.map(sectionBody) } })
      toast.add({ title: t('training.lesson-editor.saved'), color: 'success' })
      await lesson.refresh()
      return true
    }
    catch (e) {
      refusal.value = toRefusal(e)
      return false
    }
    finally {
      saving.value = false
    }
  }

  return { lesson, drafts, refusal, saving, editing, previewing, preview, images, imageAdded, videos, upload, removeNow, put, move, remove, menu, save }
}
