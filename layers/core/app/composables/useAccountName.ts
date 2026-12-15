// How a screen names an account it lists. The one anonymous account that retention detaches rows to
// is no person: it is named a former member and has no page to link to.
import { isAnonymousAccount } from '../../shared/anonymous-account'

export function useAccountName() {
  const { t } = useT()
  /** The account's name, or the screen's own word for someone with none. */
  const nameOf = (accountId: string | null | undefined, name: string | null | undefined, unnamed: string): string =>
    isAnonymousAccount(accountId) ? t('core.people.former-member') : name || unnamed
  /** The account's page, or nothing for the anonymous account. */
  const pageOf = (accountId: string, path: (id: string) => string): string | undefined =>
    isAnonymousAccount(accountId) ? undefined : path(accountId)
  return { nameOf, pageOf, isAnonymous: isAnonymousAccount }
}
