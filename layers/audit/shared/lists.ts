// The audit log's list: one row for each change the kit recorded (U10), newest first.
import { defineList } from '#kit/list-declaration'

export const SOURCE_KINDS = ['route', 'job', 'listener', 'task'] as const
// What let a change through, as the kit records it; 'refused' marks an attempt that was turned away.
export const ALLOWED_BY = ['owner', 'role', 'grant', 'self', 'signed-in', 'system', 'job', 'refused'] as const

export const activityList = defineList('audit.activity', {
  filters: {
    person: { kind: 'lookup', label: 'Person', lookup: { search: '/api/audit/people', resolve: '/api/audit/people' } },
    module: { kind: 'choice', label: 'Module' },
    source: { kind: 'choices', label: 'Done by', options: SOURCE_KINDS.map(value => ({ value, label: value })) },
    allowed: { kind: 'choices', label: 'Allowed by', options: ALLOWED_BY.map(value => ({ value, label: value })) },
    when: { kind: 'dates', label: 'When', presets: [{ value: '1d', label: 'Today' }, { value: '7d', label: 'Last 7 days' }, { value: '30d', label: 'Last 30 days' }] },
  },
  sorts: {
    when: { label: 'When', type: 'date', natural: 'desc' },
  },
  columns: {
    who: { label: 'Who', always: true, card: true },
    what: { label: 'What', always: true },
    when: { label: 'When', sort: 'when', card: true },
    allowed: { label: 'Allowed by' },
  },
  // People's own changes first: background work echoes each one several times and would bury it.
  views: {
    people: { label: 'By people', filters: { source: 'route' }, open: true },
    all: { label: 'Everything', open: true },
    background: { label: 'In the background', filters: { source: 'job,listener,task' }, open: true },
    refused: { label: 'Refused', filters: { allowed: 'refused' }, open: true },
  },
  defaultView: 'people',
  defaultSort: { key: 'when', order: 'desc' },
})
