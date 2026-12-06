// Which question columns the responses table shows, kept on this device for each form.
interface Column { questionId: string, key: string, label: string }

export function useFormsResponsesColumns(formId: () => string, columns: () => Column[] | undefined) {
  const hidden = ref<string[]>([])
  const key = () => `forms:columns:${formId()}`
  onMounted(() => {
    try { hidden.value = JSON.parse(localStorage.getItem(key()) ?? '[]') as string[] }
    catch { /* nothing kept */ }
  })
  function showColumn(id: string, on: boolean) {
    hidden.value = on ? hidden.value.filter(h => h !== id) : [...hidden.value, id]
    try { localStorage.setItem(key(), JSON.stringify(hidden.value)) }
    catch { /* storage is off: the choice lasts for this visit */ }
  }
  /** The columns menu: a tick for each question, which leaves the menu open as it changes. */
  const columnItems = computed(() => (columns() ?? []).map(c => ({
    type: 'checkbox' as const,
    label: c.label || c.key,
    checked: !hidden.value.includes(c.questionId),
    onUpdateChecked: (on: boolean) => showColumn(c.questionId, on),
    onSelect: (e: Event) => e.preventDefault(),
  })))
  return { hidden, columnItems }
}
