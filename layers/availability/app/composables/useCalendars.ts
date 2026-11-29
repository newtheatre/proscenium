// Connect a calendar (S14): the person's connections and the actions on one. The address is sent
// once, when connecting, and never comes back; Google and Microsoft come back from their consent page.
import type { ConnectionKind, ConnectionState, TentativeAs } from '../../shared/levels'

export interface Connection { id: string, kind: ConnectionKind, label: string, tentativeAs: TentativeAs, state: ConnectionState, lastSyncedAt: number | null }
export interface Calendars { offers: Record<ConnectionKind, boolean>, max: number, connections: Connection[] }

const CONSENT_PAGE = '/members/availability/calendars'
/** Where to start Identity's calendar consent for one provider (ID-48). */
export const consentStart = (provider: 'google' | 'microsoft') => `/api/core/calendar-consent/${provider}?for=availability.calendars&back=${encodeURIComponent(CONSENT_PAGE)}`

/** A refusal code the consent came back with, as the key of what to tell the person. */
export function consentMessage(code: string): string {
  const own: Record<string, string> = { 'availability.calendar.too-many': 'too-many', 'availability.calendar.off': 'off', 'core.calendar-consent.cancelled': 'cancelled', 'core.calendar-consent.not-granted': 'not-granted' }
  return `availability.calendars.consent.${own[code] ?? 'failed'}`
}

const TONE: Record<ConnectionState, 'success' | 'warning' | 'danger'> = { active: 'success', failing: 'warning', broken: 'danger' }

export async function useCalendars() {
  const { $api } = useNuxtApp()
  const { t } = useT()
  const toast = useToast()
  const { toRefusal, phrase } = useRefusal()
  const route = useRoute()
  const router = useRouter()
  const { data, status, error, refresh } = await useAPI<Calendars>('/api/availability/calendars', { key: 'availability:calendars' })
  const naming = ref<Connection | null>(null)

  async function act(path: string, body: Record<string, unknown>, done: string, method: 'POST' | 'PUT' = 'POST') {
    try {
      await $api(path, { method, body })
      toast.add({ title: done, color: 'success' })
    }
    catch (e) {
      const refusal = toRefusal(e)
      toast.add({ title: phrase(refusal.reason) ?? t('availability.calendars.failed'), description: phrase(refusal.remedy), color: 'error' })
    }
    await refresh()
  }

  const refreshNow = (c: Connection) => act(`/api/availability/calendars/${c.id}/refresh`, {}, t('availability.calendars.refreshed'))
  const disconnect = (c: Connection) => act(`/api/availability/calendars/${c.id}/disconnect`, {}, t('availability.calendars.disconnected'))
  const setTentative = (c: Connection, tentativeAs: TentativeAs) => act(`/api/availability/calendars/${c.id}`, { label: c.label, tentativeAs }, t('availability.calendars.saved'), 'PUT')
  const rename = (c: Connection, label: string) => act(`/api/availability/calendars/${c.id}`, { label, tentativeAs: c.tentativeAs }, t('availability.calendars.saved'), 'PUT')
  const tone = (s: ConnectionState) => TONE[s]

  /** Back from a provider's consent page: name the new connection, or say why it was not made. */
  async function arrived() {
    const { connected, consent } = route.query
    if (typeof consent === 'string') toast.add({ title: t(consentMessage(consent)), color: 'error' })
    if (typeof connected === 'string') naming.value = data.value?.connections.find(c => c.id === connected) ?? null
    if (consent || connected) await router.replace({ query: {} })
  }

  return { data, status, error, refresh, refreshNow, disconnect, setTentative, rename, tone, naming, arrived }
}
