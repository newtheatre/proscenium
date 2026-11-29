// How a register document reads: its state as a badge, its kind's name, its owner and review date.
import type { DocumentState } from '../../shared/governance'
import type { DocumentRow } from '../../server/register/documents'

const TONES: Record<DocumentState, 'success' | 'warning' | 'danger' | 'info' | 'neutral'> = {
  'current': 'success', 'review-due': 'warning', 'lapsed': 'danger', 'draft': 'info', 'retired': 'neutral',
}

export function useDocumentLabels(kinds: () => { id: string, label: string }[]) {
  const { t } = useT()
  const { day } = useDates()
  const kindName = (id: string) => {
    const label = kinds().find(k => k.id === id)?.label
    return label ? t(label) : id
  }
  const state = (doc: DocumentRow) => ({ tone: TONES[doc.state], label: t(`governance.document-states.${doc.state}`) })
  function line(doc: DocumentRow): string {
    const waiting = doc.latest !== null && doc.latest !== doc.current ? t('governance.documents.waiting', { number: doc.latest }) : null
    const review = doc.nextReviewOn && doc.state !== 'retired' ? t('governance.documents.review-by', { date: day(doc.nextReviewOn) }) : null
    return [kindName(doc.kind), review, waiting].filter(Boolean).join(' · ')
  }
  return { kindName, state, line }
}
