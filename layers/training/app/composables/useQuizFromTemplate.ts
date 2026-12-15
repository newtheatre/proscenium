// "Create a quiz" in K2's step editor (TR-42): a form started from Training's quiz template, published
// as it stands (it has a key and a pass mark) and attached to the course, ready for the step to pick.
const TERMS = { audience: 'signed_in', opensAt: null, closesAt: null, responseCap: null, onePerPerson: false, status: 'active' }

export function useQuizFromTemplate(courseId: Ref<string>, courseTitle: Ref<string>, refresh: () => Promise<unknown>) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const toast = useToast()
  const creating = ref(false)

  async function create(): Promise<string | null> {
    creating.value = true
    try {
      const { formId } = await $api<{ formId: string }>('/api/forms/forms', { method: 'POST', body: { title: t('training.step-editor.quiz-title', { course: courseTitle.value }), template: 'training.quiz' } })
      const { draft } = await $api<{ draft: { editRevision: number } }>(`/api/forms/forms/${encodeURIComponent(formId)}`)
      await $api(`/api/forms/forms/${encodeURIComponent(formId)}/publish`, { method: 'POST', body: { editRevision: draft.editRevision } })
      await $api(`/api/forms/slots/training.quiz/${encodeURIComponent(courseId.value)}/${encodeURIComponent(formId)}`, { method: 'PUT', body: TERMS })
      await refresh()
      toast.add({ title: t('training.step-editor.quiz-created'), description: t('training.step-editor.quiz-created-help'), color: 'success' })
      return formId
    }
    catch (e) {
      const refusal = toRefusal(e)
      toast.add({ title: phrase(refusal.reason) ?? t('training.step-editor.quiz-failed'), description: phrase(refusal.remedy), color: 'error' })
      return null
    }
    finally {
      creating.value = false
    }
  }

  return { creating, create }
}
