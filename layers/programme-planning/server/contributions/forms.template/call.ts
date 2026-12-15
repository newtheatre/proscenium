// Programme planning's template on forms.template: a season's call for proposals (PP-08).
import { callTemplate } from '../../call-template'

export default callTemplate({
  key: 'programme-planning.call',
  name: 'programme-planning.forms.call-template.name',
  description: 'programme-planning.forms.call-template.description',
  what: 'Your show',
  wanted: 'How many performances would you like?',
  submit: 'Send the proposal',
  thanks: 'Thank you. The programmers will read your proposal and let you know.',
  pitch: true,
})
