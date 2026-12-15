// The fixed choices of Communications' tables (part 2), shared by the server, the screens and the checks.
export const SIDES = ['audience', 'members'] as const
export type Side = typeof SIDES[number]
export const JOIN_MODES = ['open', 'staff-only', 'automatic'] as const
export type JoinMode = typeof JOIN_MODES[number]
export const BASES = ['consent', 'existing-customer', 'membership'] as const
export type Basis = typeof BASES[number]
export const LIST_STATES = ['active', 'archived'] as const
export const SUBSCRIPTION_STATES = ['pending', 'subscribed', 'unsubscribed'] as const
export type SubscriptionState = typeof SUBSCRIPTION_STATES[number]
export const SUBSCRIPTION_SOURCES = ['signup', 'checkout', 'account', 'form', 'staff', 'import'] as const
export type SubscriptionSource = typeof SUBSCRIPTION_SOURCES[number]
export const UNSUBSCRIBE_REASONS = ['link', 'mail-client', 'account', 'staff', 'topic-off', 'complaint'] as const
export type UnsubscribeReason = typeof UNSUBSCRIBE_REASONS[number]
export const CONSENT_ACTIONS = ['requested', 'granted', 'withdrawn', 'expired'] as const
export type ConsentAction = typeof CONSENT_ACTIONS[number]
export const CONSENT_SOURCES = [...SUBSCRIPTION_SOURCES, 'link', 'mail-client', 'topic-off', 'merge', 'merge-undo', 'complaint'] as const
export type ConsentSource = typeof CONSENT_SOURCES[number]
export const CAMPAIGN_KINDS = ['mailing', 'notice'] as const
export const CAMPAIGN_STATES = ['draft', 'in-review', 'scheduled', 'preparing', 'sending', 'paused', 'sent', 'cancelled'] as const
export const NOTICE_REASONS = ['change', 'access', 'safety', 'schedule', 'other'] as const
export const RECIPIENT_STATES = ['pending', 'handed', 'excluded'] as const
export const EXCLUDED_REASONS = ['left-list', 'topic-off', 'unreachable', 'duplicate', 'cancelled'] as const

/** A list's key: kebab-case, so it reads well in a sign-up component's markup. */
export const LIST_KEY = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/
