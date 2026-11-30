// The sign-up component's state (COM-03): the lists it offers, the boxes ticked, the address when
// signed out, and the answer, which signed out is always "check your email".
import type { SignupList } from '../../shared/views'

export function useSignup(keys: string[]) {
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const { viewer } = useViewer()
  const { data: settings } = usePublicSettings()
  const locale = computed(() => (settings.value?.['core.locale.language']?.value as string | undefined) || 'en-GB')
  const query = computed(() => ({ lists: keys.join(','), locale: locale.value }))
  const { data } = useAPI<{ lists: SignupList[] }>('/api/communications/signup', { query, key: `communications:signup:${keys.join(',')}` })

  const state = reactive<{ email: string, ticked: string[] }>({ email: '', ticked: [] })
  const answer = ref<'check-email' | 'subscribed' | null>(null)
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
  const signedIn = computed(() => viewer.value.signedIn)

  async function send(waitForToken: () => Promise<string>) {
    refusal.value = null
    const token = signedIn.value ? '' : await waitForToken()
    try {
      const result = await $api<{ state: 'check-email' | 'subscribed' }>('/api/communications/signup', {
        method: 'POST',
        body: { lists: state.ticked, locale: locale.value, ...(signedIn.value ? {} : { email: state.email.trim() }) },
        headers: { 'idempotency-key': crypto.randomUUID(), ...(token ? { 'cf-turnstile-response': token } : {}) },
      })
      answer.value = result.state
    }
    catch (e) {
      refusal.value = toRefusal(e)
    }
  }
  return { lists: computed(() => data.value?.lists ?? []), state, answer, refusal, signedIn, send }
}
