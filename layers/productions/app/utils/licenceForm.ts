// The licence form's state (PD-21): blank for a new licence, or a licence's own values to edit, and the
// body each sends. Dates are '' for none, as FieldDate keeps them.
import type { NOT_NEEDED_REASONS, LicenceRow } from '../../shared/rights'

const BLANK = {
  workTitle: '',
  authors: '',
  kind: 'performance' as LicenceRow['kind'],
  rightsHolderId: undefined as string | undefined,
  state: 'to-apply' as 'to-apply' | 'not-needed' | 'held-by-company',
  notNeededReason: undefined as typeof NOT_NEEDED_REASONS[number] | undefined,
  reference: '',
  performancesLicensed: null as number | null,
  licensedFrom: '',
  licensedTo: '',
  capacityLimit: null as number | null,
  restrictions: '',
  billingWording: '',
  billingNote: '',
  recording: 'no' as LicenceRow['recording'],
  feeBasis: 'none' as LicenceRow['feeBasis'],
  flatMinor: null as number | null,
  royaltyPercent: null as number | null,
  minimumMinor: null as number | null,
  royaltyMeasure: 'box-office.net-of-vat' as NonNullable<LicenceRow['royaltyMeasure']>,
  returnDueOn: '',
}
const str = (v: string | null) => v ?? ''

export function licenceForm(l: LicenceRow | null): typeof BLANK {
  if (!l) return { ...BLANK }
  return {
    ...BLANK,
    workTitle: l.workTitle,
    authors: str(l.authors),
    kind: l.kind,
    rightsHolderId: l.rightsHolderId ?? undefined,
    reference: str(l.reference),
    performancesLicensed: l.performancesLicensed,
    licensedFrom: str(l.licensedFrom),
    licensedTo: str(l.licensedTo),
    capacityLimit: l.capacityLimit,
    restrictions: str(l.restrictions),
    billingWording: str(l.billingWording),
    billingNote: str(l.billingNote),
    recording: l.recording,
    feeBasis: l.feeBasis,
    flatMinor: l.flatMinor,
    royaltyPercent: l.royaltyBp == null ? null : l.royaltyBp / 100,
    minimumMinor: l.minimumMinor,
    royaltyMeasure: l.royaltyMeasure ?? BLANK.royaltyMeasure,
    returnDueOn: str(l.returnDueOn),
  }
}
export type LicenceForm = ReturnType<typeof licenceForm>

const royalty = (basis: string) => basis === 'royalty' || basis === 'royalty-with-minimum'

/** The fields the server takes; fee columns the basis does not use are cleared. */
export function licenceBody(f: LicenceForm) {
  const blank = (v: string) => v.trim() || null
  return {
    workTitle: f.workTitle.trim(),
    authors: blank(f.authors),
    kind: f.kind,
    rightsHolderId: f.rightsHolderId ?? null,
    reference: blank(f.reference),
    performancesLicensed: f.performancesLicensed,
    licensedFrom: f.licensedFrom || null,
    licensedTo: f.licensedTo || null,
    capacityLimit: f.capacityLimit,
    restrictions: blank(f.restrictions),
    billingWording: blank(f.billingWording),
    billingNote: blank(f.billingNote),
    recording: f.recording,
    feeBasis: f.feeBasis,
    flatMinor: f.feeBasis === 'flat' || f.feeBasis === 'per-performance' ? f.flatMinor : null,
    royaltyBp: royalty(f.feeBasis) && f.royaltyPercent != null ? Math.round(f.royaltyPercent * 100) : null,
    royaltyMeasure: royalty(f.feeBasis) ? f.royaltyMeasure : null,
    minimumMinor: f.feeBasis === 'royalty-with-minimum' ? f.minimumMinor : null,
  }
}
