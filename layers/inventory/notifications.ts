// What Inventory tells people (part 5, "Notification types"). All are about a person's own loan or
// their department's work, so none can be switched off. Borrowers' messages open My loans; the
// department's open the loan page.
const base = { category: 'transactional' as const, side: 'members' as const, channels: ['email' as const, 'inbox' as const] }
const text = 'text' as const
const mine = '/members/kit/loans/{{ loan }}'
const theirs = '/console/inventory/loans/{{ loan }}'

export const notificationTypes = [{
  ...base,
  id: 'inventory.loan-requested',
  link: theirs,
  variables: { department: text, borrower: text, starts: text, due: text, loan: text },
  wording: { 'en-GB': {
    subject: 'Kit requested from {{ department }}: {{ borrower }}',
    body: '**{{ borrower }}** would like to borrow kit from {{ department }}, from {{ starts }} until {{ due }}. Approve it, or decline it with a note.',
    action: 'See the request',
  } },
}, {
  ...base,
  id: 'inventory.loan-decided',
  link: mine,
  variables: { department: text, decision: text, outcome: text, loan: text },
  wording: { 'en-GB': {
    subject: 'Kit from {{ department }}: {{ decision }}',
    body: '{{ outcome }}',
    action: 'See the loan',
  } },
}, {
  ...base,
  id: 'inventory.loan-due',
  link: mine,
  variables: { department: text, due: text, loan: text },
  wording: { 'en-GB': {
    subject: 'Kit due back to {{ department }} on {{ due }}',
    body: 'Please bring back the kit you borrowed from {{ department }} by the end of **{{ due }}**. If you need it for longer, ask for more time before then.',
    action: 'See the loan',
  } },
}, {
  ...base,
  id: 'inventory.loan-overdue',
  link: mine,
  variables: { department: text, due: text, loan: text },
  wording: { 'en-GB': {
    subject: 'Overdue kit: please return it to {{ department }}',
    body: 'The kit you borrowed from {{ department }} was due back on **{{ due }}**. Please bring it back as soon as you can, or ask the department for more time.',
    action: 'See the loan',
  } },
}, {
  ...base,
  id: 'inventory.loan-cancelled',
  link: mine,
  variables: { department: text, why: text, loan: text },
  wording: { 'en-GB': {
    subject: 'Kit loan from {{ department }} cancelled',
    body: 'Your loan of kit from {{ department }} has been cancelled. {{ why }}',
    action: 'See the loan',
  } },
}, {
  ...base,
  id: 'inventory.request-cancelled',
  link: theirs,
  variables: { department: text, borrower: text, why: text, loan: text },
  wording: { 'en-GB': {
    subject: 'Kit request cancelled: {{ borrower }}',
    body: 'The loan of kit from {{ department }} to **{{ borrower }}** has been cancelled. {{ why }} Anything promised to it is free again.',
    action: 'See the loan',
  } },
}, {
  ...base,
  id: 'inventory.loan-more-time',
  link: theirs,
  variables: { department: text, borrower: text, due: text, wanted: text, loan: text },
  wording: { 'en-GB': {
    subject: 'More time asked for: {{ borrower }}',
    body: '**{{ borrower }}** asks to keep kit from {{ department }} until **{{ wanted }}**. It is due back on {{ due }}. Extend the loan, or say no.',
    action: 'See the loan',
  } },
}, {
  ...base,
  id: 'inventory.loan-more-time-answered',
  link: mine,
  variables: { department: text, answer: text, due: text, loan: text },
  wording: { 'en-GB': {
    subject: 'More time with kit from {{ department }}: {{ answer }}',
    body: 'You asked {{ department }} for more time with the kit you borrowed. Their answer: **{{ answer }}**. It is due back by the end of **{{ due }}**.',
    action: 'See the loan',
  } },
}, {
  ...base,
  id: 'inventory.loan-dates-kept',
  link: theirs,
  variables: { department: text, borrower: text, due: text, wanted: text, loan: text },
  wording: { 'en-GB': {
    subject: 'Kit for {{ borrower }} cannot follow its new dates',
    body: 'The performances of **{{ borrower }}** have moved, so its kit from {{ department }} should now come back on {{ wanted }}. Something on the list is promised elsewhere by then, so it is still due back on **{{ due }}**. Look at the loan to sort it out.',
    action: 'See the loan',
  } },
}, {
  ...base,
  id: 'inventory.hired-in-due',
  link: '/console/inventory/items/{{ item }}',
  variables: { kit: text, owner: text, due: text, item: text },
  wording: { 'en-GB': {
    subject: 'Hired-in kit due back to {{ owner }} on {{ due }}',
    body: '**{{ kit }}** must go back to {{ owner }} by **{{ due }}**. Return it, or arrange a longer hire and change the date on the item.',
    action: 'See the item',
  } },
}, {
  ...base,
  id: 'inventory.inspections-due',
  link: '/console/inventory/inspections',
  variables: { department: text, overdue: text, due: text, by: text },
  wording: { 'en-GB': {
    subject: 'Inspections for {{ department }}: {{ overdue }} overdue, {{ due }} due soon',
    body: 'In **{{ department }}**, {{ overdue }} inspections are overdue and {{ due }} more fall due by **{{ by }}**. Plan a session before they block lending.',
    action: 'See what is due',
  } },
}, {
  ...base,
  id: 'inventory.fault-reported',
  link: '/console/inventory/faults/{{ fault }}',
  variables: { item: text, department: text, safety: text, fault: text },
  wording: { 'en-GB': {
    subject: 'Fault reported: {{ item }}',
    body: 'A fault has been reported on **{{ item }}** in {{ department }}. {{ safety }} Repair it or write it off from the faults list.',
    action: 'See the fault',
  } },
}, {
  ...base,
  id: 'inventory.kit-withdrawn',
  link: theirs,
  variables: { department: text, item: text, loan: text },
  wording: { 'en-GB': {
    subject: 'Kit withdrawn from a loan: {{ item }}',
    body: '**{{ item }}** has been disposed of, so it has come off a loan from {{ department }} that it was promised to. Find something else for the borrower, or tell them.',
    action: 'See the loan',
  } },
}]
