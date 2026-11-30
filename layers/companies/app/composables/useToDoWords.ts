// How what a contact owes is worded, on Your companies and Your engagement (part 5, "To do").
import type { ToDo } from '../../shared/views'

export function useToDoWords() {
  const { t } = useT()
  const dates = useDates()
  return (item: ToDo) => item.kind === 'name-guests'
    ? t('companies.mine.name-guests', { count: item.count, when: item.due ? dates.dateTime(item.due) : '' })
    : t(`companies.mine.${item.kind}`)
}
