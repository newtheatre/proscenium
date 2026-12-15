// Programme planning's template on forms.template: a festival's call for acts (PP-08).
import { callTemplate } from '../../call-template'

export default callTemplate({
  key: 'programme-planning.festival-call',
  name: 'programme-planning.forms.festival-call-template.name',
  description: 'programme-planning.forms.festival-call-template.description',
  what: 'Your act',
  wanted: 'How many times would you like to perform it during the festival?',
  submit: 'Apply',
  thanks: 'Thank you. The festival team will read your application and let you know.',
  company: true,
})
