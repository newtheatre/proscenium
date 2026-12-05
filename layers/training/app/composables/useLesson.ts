// M10 A lesson (TR-40, TR-41): one section at a time, opened in order. Going back is free; moving on
// reaches the section on the server, and reaching the last signs the lesson off.
import type { LessonView } from '../../server/lessons'

export function useLesson(courseId: MaybeRefOrGetter<string>, stepId: MaybeRefOrGetter<string>) {
  const act = useTrainingAct()
  const { toRefusal } = useRefusal()
  const base = computed(() => `/api/training/courses/${encodeURIComponent(toValue(courseId))}/steps/${encodeURIComponent(toValue(stepId))}`)
  const lesson = useAPI<LessonView>(() => `${base.value}/lesson`, { key: `training:lesson:${toValue(stepId)}` })
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
  const sections = computed(() => lesson.data.value?.sections ?? [])
  // Opens on the first section not yet reached, or the first of a finished lesson. Derived rather than
  // set by a watcher, so the server renders the same section the browser shows.
  const chosen = ref<number | null>(null)
  const index = computed(() => chosen.value ?? Math.max(0, sections.value.findIndex(x => !x.reached)))

  const current = computed(() => sections.value[index.value])
  const last = computed(() => index.value === sections.value.length - 1)

  function go(at: number) {
    if (sections.value[at]?.open) chosen.value = at
  }

  /** Reaches the open section and moves on. Resolves with the outcome when that finished the lesson, with any training record it completed. */
  async function next(): Promise<{ recordId: string | null } | null> {
    const section = current.value
    const at = index.value
    if (!section) return null
    refusal.value = null
    try {
      const done = section.reached ? { done: lesson.data.value!.done, recordId: null } : await act<{ done: boolean, recordId: string | null }>(`${base.value}/sections/${encodeURIComponent(section.id)}/reached`, { method: 'POST', body: {} })
      await lesson.refresh()
      if (at === sections.value.length - 1) return done.done ? { recordId: done.recordId } : null
      chosen.value = at + 1
      return null
    }
    catch (e) {
      refusal.value = toRefusal(e)
      return null
    }
  }

  return { lesson, sections, current, index, last, refusal, go, next }
}
