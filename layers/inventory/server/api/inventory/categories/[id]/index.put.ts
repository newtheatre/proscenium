// Changes a category. Kinds added fall due for its items; kinds taken off leave them (N1).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { categoryRow, updateCategory } from '../../../../departments'
import { categoryInput } from '../../../../inputs'

export default defineRoute({
  ability: 'inventory.setup.manage',
  rateLimit: 'write',
  idempotent: true,
  input: categoryInput.omit({ departmentId: true }),
}, async (event, { input, unit }) => {
  await updateCategory(unit.view(), await categoryRow(getRouterParam(event, 'id', { decode: true })!), input)
  return { categoryId: getRouterParam(event, 'id', { decode: true }) }
})
