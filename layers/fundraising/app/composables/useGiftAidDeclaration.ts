// The Gift Aid declaration a donor makes (FR-20, FR-22): their name, house and postcode, and which
// gifts it covers. Unticked until the donor adds it; sent with the wording version they were shown.
export interface GiftAidOffer { version: number, charity: string, ratePercent: number }
export interface DeclarationState { adding: boolean, scope: 'single' | 'enduring', title: string, firstName: string, lastName: string, house: string, postcode: string, overseas: boolean }

export function useGiftAidDeclaration(adding = false) {
  const { t } = useT()
  const declaration = reactive<DeclarationState>({ adding, scope: 'enduring', title: '', firstName: '', lastName: '', house: '', postcode: '', overseas: false })

  function validate(): { name: string, message: string }[] {
    if (!declaration.adding) return []
    type Needed = ['firstName' | 'lastName' | 'house' | 'postcode', string]
    const needed: Needed[] = [['firstName', 'first-name'], ['lastName', 'last-name'], ['house', 'house'], ...(declaration.overseas ? [] : [['postcode', 'postcode'] as Needed])]
    return needed.filter(([field]) => !declaration[field].trim()).map(([name, key]) => ({ name, message: t(`fundraising.gift-aid.${key}-needed`) }))
  }

  function body(offer: GiftAidOffer | null) {
    if (!declaration.adding || !offer) return undefined
    return {
      title: declaration.title.trim() || undefined,
      firstName: declaration.firstName.trim(),
      lastName: declaration.lastName.trim(),
      house: declaration.house.trim(),
      postcode: declaration.overseas ? undefined : declaration.postcode.trim(),
      overseas: declaration.overseas || undefined,
      scope: declaration.scope,
      wordingVersion: offer.version,
    }
  }

  return { declaration, validate, body }
}
