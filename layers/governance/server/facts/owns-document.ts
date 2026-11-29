// governance.owns-document (D2, D8): the person a document names as owner, or a holder today of the
// post that owns it. It lets an owner upload versions and retire the document.
import { defineFact, first } from '#kit'
import { canonicalAccount } from '#modules/core'
import { holdsOffice, officeHolders } from '../office'

async function ownerOf(record?: { type: string, id: string }) {
  if (record?.type !== 'governance.document') return null
  return first<{ postId: string | null, accountId: string | null }>('SELECT owner_post_id AS postId, owner_account_id AS accountId FROM governance_documents WHERE id = ?', record.id)
}

export default defineFact(async (actor, record) => {
  if (actor.kind !== 'person' || !actor.accountId) return false
  const owner = await ownerOf(record)
  if (owner?.postId) return holdsOffice(actor.accountId, { post: owner.postId })
  return !!owner?.accountId && await canonicalAccount(owner.accountId) === await canonicalAccount(actor.accountId)
}, {
  holders: async (record) => {
    const owner = await ownerOf(record)
    if (owner?.postId) return officeHolders({ post: owner.postId })
    return owner?.accountId ? [await canonicalAccount(owner.accountId)] : []
  },
})
