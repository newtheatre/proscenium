// The one account that rows detached from their person by retention belong to. It has no row in
// core_accounts and no page: screens name it a former member and never link it (core.people.former-member).
export const ANONYMOUS_ACCOUNT = 'acc_anonymous'

/** What a file or a server-made message calls it, matching core.people.former-member. */
export const ANONYMOUS_ACCOUNT_NAME = 'Former member (anonymised)'

export const isAnonymousAccount = (id: string | null | undefined): boolean => id === ANONYMOUS_ACCOUNT
