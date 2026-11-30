// EL-22 (part 5): the notices Elections sends, all transactional, to members by email and inbox. A
// decision is two types, since wording has no conditions.
const text = 'text' as const
const base = { category: 'transactional' as const, side: 'members' as const, channels: ['email' as const, 'inbox' as const], link: '/elections/{{ id }}' }
const words = (subject: string, body: string, action = 'See the election') => ({ 'en-GB': { subject, body, action } })

export const noticeTypes = [
  {
    ...base,
    id: 'elections.notice',
    variables: { id: text, title: text, opens: text, closes: text },
    wording: words('Notice of election: {{ title }}', '{{ theatre }} is holding an election: **{{ title }}**.\n\nVoting opens on {{ opens }} and closes on {{ closes }}.'),
  },
  {
    ...base,
    id: 'elections.nominations-open',
    variables: { id: text, title: text, closes: text },
    wording: words('Nominations are open for {{ title }}', 'Nominations for **{{ title }}** are open until {{ closes }}.', 'Stand for election'),
  },
  {
    ...base,
    id: 'elections.nomination-request',
    link: '/account/elections',
    variables: { id: text, title: text, contest: text, nominator: text },
    wording: words('{{ nominator }} has nominated you for {{ contest }}', '{{ nominator }} has nominated you for **{{ contest }}** in {{ title }}. You stand only if you accept, while nominations are open.', 'Accept or decline'),
  },
  {
    ...base,
    id: 'elections.support-request',
    link: '/elections/requests/{{ request }}',
    variables: { id: text, title: text, contest: text, nominee: text, role: text, request: text },
    wording: words('{{ nominee }} asks you to {{ role }} their nomination', '{{ nominee }} stands for **{{ contest }}** in {{ title }} and asks you to {{ role }} their nomination. It counts only if you confirm, while nominations are open.', 'Answer'),
  },
  {
    ...base,
    id: 'elections.nomination-valid',
    variables: { id: text, title: text, contest: text },
    wording: words('Your nomination for {{ contest }} is valid', 'The returning officer has accepted your nomination for **{{ contest }}** in {{ title }}. Your name will be on the ballot paper.'),
  },
  {
    ...base,
    id: 'elections.nomination-rejected',
    variables: { id: text, title: text, contest: text, reason: text },
    wording: words('Your nomination for {{ contest }} was not accepted', 'The returning officer has not accepted your nomination for **{{ contest }}** in {{ title }}.\n\n{{ reason }}'),
  },
  {
    ...base,
    id: 'elections.voting-open',
    variables: { id: text, title: text, closes: text },
    wording: words('Voting is open in {{ title }}', 'Voting in **{{ title }}** is open until {{ closes }}.', 'Vote'),
  },
  {
    ...base,
    id: 'elections.voting-reminder',
    variables: { id: text, title: text, closes: text },
    wording: words('Voting in {{ title }} closes soon', 'You have not voted in **{{ title }}** yet. Voting closes on {{ closes }}.', 'Vote'),
  },
  {
    ...base,
    id: 'elections.voting-extended',
    variables: { id: text, title: text, closes: text, reason: text },
    wording: words('Voting in {{ title }} now closes on {{ closes }}', 'The returning officer has extended voting in **{{ title }}**. It now closes on {{ closes }}.\n\n{{ reason }}'),
  },
  {
    ...base,
    id: 'elections.cast',
    variables: { id: text, title: text },
    wording: words('You have voted in {{ title }}', 'Your vote in **{{ title }}** is recorded. Nobody, the returning officer included, can see how you voted.'),
  },
  {
    ...base,
    id: 'elections.results-declared',
    link: '/elections/{{ id }}/results',
    variables: { id: text, title: text },
    wording: words('Results of {{ title }}', 'The returning officer has declared the results of **{{ title }}**.', 'See the results'),
  },
  {
    ...base,
    id: 'elections.challenged',
    link: '/console/elections/{{ id }}?tab=results',
    variables: { id: text, title: text, contest: text, from: text, text },
    wording: words('{{ from }} challenges the result of {{ contest }}', '{{ from }} challenges the result of **{{ contest }}** in {{ title }}:\n\n{{ text }}\n\nThe result stays provisional until you dismiss the challenge, recount or set the result aside.', 'Answer the challenge'),
  },
  {
    ...base,
    id: 'elections.cancelled',
    variables: { id: text, title: text, reason: text },
    wording: words('{{ title }} is cancelled', 'The election **{{ title }}** has been cancelled.\n\n{{ reason }}'),
  },
]
