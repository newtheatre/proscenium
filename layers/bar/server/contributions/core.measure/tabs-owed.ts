// What open bar tabs owe, now (Reports part 5): staff and floating tabs not yet paid, each tab's total
// once (a joined tab's is already in the tab it joined). Not in the ledger until paid.
import { all, defineMeasure } from '#kit'

export default defineMeasure({
  label: 'bar.measures.tabs-owed',
  unit: 'money',
  combine: 'level',
  by: [],
  ability: 'bar.tab.view',
  async read(query) {
    if (query.scope || query.by.length) return 'unsupported'
    const rows = await all<{ currency: string, total: number }>("SELECT currency, sum(total_minor) AS total FROM bar_tabs WHERE state IN ('open', 'settling') GROUP BY currency")
    return { rows: rows.map(r => ({ keys: {}, currency: r.currency, value: r.total })) }
  },
})
