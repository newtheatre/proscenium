// What can be done to a register document from its row or its page (screens, Documents): upload a
// version, sign off the latest, review the version in force unchanged, make public, retire.
import type { DropdownMenuItem } from '@nuxt/ui'
import type { DocumentPermissions } from '../../server/register/detail'
import type { DocumentRow } from '../../server/register/documents'

export type DocumentWithPermissions = DocumentRow & DocumentPermissions

export function useDocumentActions(done: () => unknown, upload: (doc: DocumentRow) => void) {
  const { t } = useT()
  const toast = useToast()
  const { confirm } = useConfirm()
  const { act, refusal, busy } = useGovernanceAct()
  const path = (doc: DocumentRow, action: string) => `/api/governance/documents/${encodeURIComponent(doc.id)}/${action}`

  async function after(ok: unknown, title: string) {
    if (!ok) return
    toast.add({ title, color: 'success' })
    await done()
  }

  async function signOff(doc: DocumentRow, kind: 'approved' | 'reviewed-unchanged') {
    const number = kind === 'approved' ? doc.latest : doc.current
    if (number === null) return
    const words = kind === 'approved' ? 'sign-off' : 'review'
    if (!await confirm({ verb: t(`governance.document-actions.${words}`), thing: t('governance.document-actions.version-of', { number, title: doc.title }), consequence: t(`governance.document-actions.${words}-consequence`), tone: 'primary' })) return
    await after(await act(path(doc, 'sign-off'), { method: 'POST', body: { kind, number } }), t(`governance.document-actions.${words}-done`, { title: doc.title }))
  }

  async function publish(doc: DocumentRow) {
    if (!await confirm({ verb: t('governance.document-actions.publish'), thing: doc.title, consequence: t('governance.document-actions.publish-consequence'), tone: 'primary' })) return
    await after(await act(path(doc, 'publish'), { method: 'POST', body: {} }), t('governance.document-actions.publish-done', { title: doc.title }))
  }

  async function retire(doc: DocumentRow) {
    if (!await confirm({ verb: t('governance.document-actions.retire'), thing: doc.title, consequence: t('governance.document-actions.retire-consequence') })) return
    await after(await act(path(doc, 'retire'), { method: 'POST', body: {} }), t('governance.document-actions.retire-done', { title: doc.title }))
  }

  /** The row's and the page's menu, with only what this person may do now; a page that shows Upload as its main action leaves it out. */
  function items(doc: DocumentWithPermissions, withUpload = true): DropdownMenuItem[][] {
    const waiting = doc.latest !== null && doc.latest !== doc.current
    return [[
      ...(doc.mayUpload && withUpload ? [{ label: t('governance.document-actions.upload'), icon: 'i-lucide-file-up', onSelect: () => upload(doc) }] : []),
      ...(doc.maySignOff && waiting ? [{ label: t('governance.document-actions.sign-off'), icon: 'i-lucide-signature', onSelect: () => signOff(doc, 'approved') }] : []),
      ...(doc.maySignOff && doc.current !== null ? [{ label: t('governance.document-actions.review'), icon: 'i-lucide-calendar-check', onSelect: () => signOff(doc, 'reviewed-unchanged') }] : []),
      ...(doc.mayPublish ? [{ label: t('governance.document-actions.publish'), icon: 'i-lucide-globe', onSelect: () => publish(doc) }] : []),
    ], doc.mayRetire ? [{ label: t('governance.document-actions.retire'), icon: 'i-lucide-archive', onSelect: () => retire(doc) }] : []].filter(group => group.length)
  }
  return { items, refusal, busy }
}
