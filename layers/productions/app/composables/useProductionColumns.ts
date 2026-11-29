// PD-34: the console list's Productions columns, fetched once for the page; every cell shares the request.
import type { ListColumnsRow } from '../../shared/productions'

export function useProductionColumns(rowId: () => string) {
  const { data } = useAPI<{ rows: Record<string, ListColumnsRow> }>('/api/productions/columns', { key: 'productions:list-columns', default: () => ({ rows: {} }) })
  return computed<ListColumnsRow>(() => data.value?.rows[rowId()] ?? {})
}
