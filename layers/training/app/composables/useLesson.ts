// M10 A lesson (TR-40, TR-41): one section at a time, opened in order. Going back is free; moving on
// reaches the section on the server, and reaching the last signs the lesson off.
import type { LessonView } from '../../server/lessons'

export function useLesson(courseId: MaybeRefOrGetter<string>, stepId: MaybeRefOrGetter<string>) {
  const act = useTrainingAct()
  const { toRefusal } = useRefusal()
  const base = computed(() => `/api/training/courses/${encodeURIComponent(toValue(courseId))}/steps/${encodeURIComponent(toValue(stepId))}`)
  const lesson = useAPI<LessonView>(() => `${base.value}/lesson`, { key: `training:lesson:${toValue(stepId)}` })
  const index = ref(0)
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)

  // Opens on the first section not yet reached, or the first of a finished lesson.
  watch(() => lesson.data.value, (view) => {
    if (!view) return
    const at = view.sections.findIndex(x => !x.reached)
    index.value = at < 0 ? 0 : at
  }, { once: true, immediate: true })

  const sections = computed(() => lesson.data.value?.sections ?? [])
  const current = computed(() => sections.value[index.value])
  const last = computed(() => index.value === sections.value.length - 1)

  function go(at: number) {
    if (sections.value[at]?.open) index.value = at
  }

  /** Reaches the open section and moves on. Resolves true when that finished the lesson. */
  async function next(): Promise<boolean> {
    const section = current.value
    if (!section) return false
    refusal.value = null
    try {
      const done = section.reached ? { done: lesson.data.value!.done } : await act<{ done: boolean }>(`${base.value}/sections/${encodeURIComponent(section.id)}/reached`, { method: 'POST', body: {} })
      await lesson.refresh()
      if (last.value) return done.done
      index.value += 1
      return false
    }
    catch (e) {
      refusal.value = toRefusal(e)
      return false
    }
  }

  return { lesson, sections, current, index, last, refusal, go, next }
}
