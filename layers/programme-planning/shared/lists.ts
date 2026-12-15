// Programme planning's declared lists: what a person can filter and sort by. The source in
// server/lists binds each key to the table; the page puts the words through t().
import { defineList } from '#kit/list-declaration'
import { ENTRY_KINDS, ENTRY_SOURCES, ENTRY_STATES } from './plans'

const options = (values: readonly string[]) => values.map(value => ({ value, label: value }))

/** Screen 5: a plan's entries. Nothing personal or free-text is listed or searched. */
export const entriesList = defineList('programme-planning.entries', {
  filters: {
    state: { kind: 'choices', label: 'State', options: options(ENTRY_STATES) },
    source: { kind: 'choices', label: 'Came from', options: options(ENTRY_SOURCES) },
    kind: { kind: 'choices', label: 'Kind', options: options(ENTRY_KINDS) },
    placed: { kind: 'choice', label: 'Placed', options: options(['short', 'full']) },
    warnings: { kind: 'yes-no', label: 'Has warnings' },
    // PP-36: a proposal back with its proposer for changes, so nobody can decide it yet.
    waiting: { kind: 'yes-no', label: 'Waiting on the proposer' },
    // The theatre's own collections: the page supplies them.
    collection: { kind: 'choices', label: 'Collection' },
  },
  sorts: {
    title: { label: 'Title', type: 'text' },
    added: { label: 'Added', type: 'date', natural: 'desc' },
  },
  columns: {
    title: { label: 'Title', sort: 'title', always: true, card: true },
    state: { label: 'State', card: true },
    stage: { label: 'Call stage', card: true },
    kind: { label: 'Kind' },
    source: { label: 'Came from' },
    placed: { label: 'Placed', card: true },
    added: { label: 'Added', sort: 'added', hidden: true },
  },
  views: {
    open: { label: 'On the board', filters: { state: 'candidate,accepted' } },
    candidates: { label: 'To decide', filters: { state: 'candidate' } },
    all: { label: 'All' },
  },
  defaultView: 'open',
  defaultSort: { key: 'title', order: 'asc' },
})
