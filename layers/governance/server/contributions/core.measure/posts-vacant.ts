// Posts vacant: posts of live bodies with an empty seat (level, today only).
import { defineMeasure } from '#kit'
import { vacantPosts } from '../../health'
import { levelToday } from '../../measures'

export default defineMeasure({
  label: 'governance.measures.posts-vacant',
  unit: 'count',
  combine: 'level',
  by: [],
  ability: 'governance.term.view',
  read: query => levelToday(query, async () => [{ keys: {}, value: await vacantPosts() }]),
})
