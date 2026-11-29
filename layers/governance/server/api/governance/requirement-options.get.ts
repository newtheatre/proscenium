// What a post may require of its holders (GV-17): every switched-on source's options, such as being
// on another body, a competency or membership. Seat booking schemes are about tickets, not office.
import { defineRoute, requirements, usePoint } from '#kit'

const NOT_FOR_POSTS = new Set(['core.access-scheme'])

export default defineRoute({ ability: 'governance.post.manage', rateLimit: 'default' }, async () => {
  const ids = (await usePoint('core.requirement')).map(c => c.id).filter(id => !NOT_FOR_POSTS.has(id))
  const options = (await Promise.all(ids.map(id => requirements.options(id, '')))).flat()
  return { options: options.map(o => ({ value: o.reference, label: o.label })) }
})
