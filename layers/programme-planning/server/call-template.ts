// The two call templates (PP-08): one form, worded for a season's call or a festival's, with the
// arrival and resubmit moves making the entry and the accepting move making the show. Plain data in
// forms' definition format (1); programme planning imports nothing from forms.
import { ENTRY_LIMITS, NEEDS_OFFERED } from '../shared/plans'
import { CALL_SLOT } from './call'

const q = (id: string, type: string, label: string, more: Record<string, unknown> = {}) => ({ kind: 'question', id, key: id.replace(/-/g, '_'), type, label, dataClass: 'internal', ...more })
const whole = (min: number, max: number) => ({ validation: [{ rule: 'whole' }, { rule: 'min', value: min }, { rule: 'max', value: max }] })
const make = {
  action: 'programme-planning.make-entry',
  map: {
    'title': 'title', 'minutes': 'minutes', 'getIn': 'get-in', 'getOut': 'get-out', 'wanted': 'wanted', 'rights': 'rights', 'needs': 'needs', 'slots': 'slots', 'collections': 'collections',
    'windows': 'windows', 'windows.kind': 'window-kind', 'windows.from': 'window-from', 'windows.to': 'window-to',
    'team': 'team', 'team.name': 'team-name', 'team.role': 'team-role', 'team.email': 'team-email',
  },
}
const credit = { 'team': 'team', 'team.name': 'team-name', 'team.role': 'team-role', 'team.section': 'team-section' }
const SECTIONS = ['Cast', 'Creative team', 'Production team', 'Crew', 'Band'].map(label => ({ id: label.toLowerCase().replaceAll(' ', '-'), label }))
const KINDS = [{ id: 'can', label: 'It can play then' }, { id: 'cannot', label: 'It cannot play then' }, { id: 'prefer', label: 'It would rather play then' }]

interface Wording { key: string, name: string, description: string, what: string, wanted: string, submit: string, thanks: string, pitch?: boolean, company?: boolean }

const DECIDE = (from: string, suffix: string, map: Record<string, string> = credit) => [
  { key: `accept${suffix}`, from, to: 'accepted', label: 'Accept', who: 'staff', actions: [{ id: 'accept_entry', action: 'programme-planning.accept-entry', map }] },
  { key: `decline${suffix}`, from, to: 'declined', label: 'Decline', who: 'staff' },
]
// A season's call can shortlist proposals and invite some to pitch before deciding; each is decided from there too.
const PITCH = {
  stages: [{ key: 'shortlisted', name: 'Shortlisted', kind: 'in_review' }, { key: 'pitch', name: 'Invited to pitch', kind: 'in_review' }],
  transitions: [
    { key: 'shortlist', from: 'considering', to: 'shortlisted', label: 'Shortlist', who: 'staff' },
    { key: 'invite', from: 'shortlisted', to: 'pitch', label: 'Invite to pitch', who: 'staff' },
    ...DECIDE('shortlisted', '_shortlisted'),
    ...DECIDE('pitch', '_pitch'),
  ],
}

// FP-1: the festival's call asks who is applying, so acceptance finds or makes that company rather than one in the applicant's name.
const COMPANY = q('company', 'text.short', 'Company or society', { help: 'The society or company the act is from. Leave it blank if it is just you.' })

export function callTemplate(w: Wording) {
  return {
    key: w.key,
    name: w.name,
    description: w.description,
    slots: [CALL_SLOT],
    definition: {
      format: 1,
      pages: [
        {
          id: 'page-show',
          title: w.what,
          items: [
            q('title', 'text.short', 'What is it called?', { required: true }),
            ...(w.company ? [COMPANY] : []),
            q('pitch', 'text.long', 'Tell us about it', { required: true, dataClass: 'free-text' }),
            q('minutes', 'number', 'How long does it run, in minutes, including any interval?', whole(1, ENTRY_LIMITS.minutes)),
            q('wanted', 'number', w.wanted, whole(1, ENTRY_LIMITS.wanted)),
            q('rights', 'yesno', 'Does it need performing rights?', { help: 'A published play or musical usually does. Your own new writing does not.' }),
          ],
        },
        {
          id: 'page-space',
          title: 'What it needs',
          items: [
            q('get-in', 'number', 'How long do you need to set up, in minutes?', whole(0, ENTRY_LIMITS.getInOut)),
            q('get-out', 'number', 'How long do you need to clear away, in minutes?', whole(0, ENTRY_LIMITS.getInOut)),
            q('needs', 'choice.multiple', 'Which of these does it need?', { options: NEEDS_OFFERED.map(label => ({ id: label.toLowerCase().replaceAll(' ', '-'), label })) }),
            q('slots', 'record', 'Which of our slots would suit it?', { source: 'programme-planning.offered-slot', multiple: true, help: 'Your first choice first. Leave it blank if any time suits.' }),
            {
              kind: 'group', id: 'windows', key: 'windows', label: 'Times it can or cannot play', help: 'Leave it empty if any time suits.',
              items: [
                q('window-kind', 'choice.single', 'Can it play then?', { required: true, options: KINDS }),
                q('window-from', 'datetime', 'From', { required: true }),
                q('window-to', 'datetime', 'Until', { required: true }),
              ],
            },
            q('collections', 'record', 'Is it part of any of these?', { source: 'programme-planning.collection', multiple: true, help: 'A festival, a strand or a series. Leave it blank if not.' }),
          ],
        },
        {
          id: 'page-team',
          title: 'Who is in it',
          items: [
            {
              kind: 'group', id: 'team', key: 'team', label: 'The team so far', help: 'Anyone you know will be in it or working on it. We credit them by these names if we take the show.',
              items: [
                q('team-name', 'text.short', 'Name', { required: true, dataClass: 'personal' }),
                q('team-role', 'text.short', 'What they do', { required: true, help: 'Director, Stage manager, or the part they play.' }),
                q('team-section', 'choice.single', 'Which part of the credits?', { options: SECTIONS }),
                q('team-email', 'email', 'Their email address', { dataClass: 'personal', help: 'If they have an account with us, we add them to the proposal so we can see when they are busy.' }),
              ],
            },
          ],
        },
      ],
      workflow: {
        stages: [
          { key: 'received', name: 'Received', kind: 'pending' },
          { key: 'considering', name: 'Being considered', kind: 'in_review' },
          ...(w.pitch ? PITCH.stages : []),
          { key: 'returned', name: 'Changes asked for', kind: 'returned' },
          { key: 'accepted', name: 'Accepted', kind: 'approved' },
          { key: 'declined', name: 'Not this time', kind: 'declined' },
        ],
        transitions: [
          // The title is required, so every proposal takes this move as it arrives.
          { key: 'arrive', from: 'received', to: 'considering', label: 'Put it on the board', who: 'system', when: { left: { answer: 'title' }, op: 'answered' }, actions: [{ id: 'make_entry', ...make }] },
          { key: 'return', from: 'considering', to: 'returned', label: 'Ask for changes', who: 'staff' },
          { key: 'resubmit', from: 'returned', to: 'considering', label: 'Send the changes', who: 'submitter', actions: [{ id: 'update_entry', ...make }] },
          ...DECIDE('considering', '', w.company ? { ...credit, company: 'company' } : credit),
          ...(w.pitch ? PITCH.transitions : []),
        ],
      },
      presentation: { submitLabel: w.submit, confirmation: w.thanks },
    },
  }
}
