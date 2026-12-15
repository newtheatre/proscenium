// Signing out is a POST from a button, never a link: a link can be followed by a prefetcher or a
// cross-site page. Identity's endpoint takes a JSON body.
import { forgetSignedInCopies, unsentWrites } from '../utils/device-copies'

export const SIGN_OUT_PATH = '/api/core/sign-out'

export function useSignOut() {
  const { $api } = useNuxtApp()
  const { t } = useT()
  const { confirm } = useConfirm()
  async function signOut() {
    let waiting = 0
    try { waiting = unsentWrites(localStorage) }
    catch { /* storage refused: nothing is waiting on this device */ }
    if (waiting && !(await confirm({ verb: t('core.menu.sign-out'), thing: t('core.sign-out.unsent-thing'), consequence: t('core.sign-out.unsent-consequence', { count: waiting }), button: t('core.sign-out.unsent-button') }))) return
    await $api(SIGN_OUT_PATH, { method: 'POST', body: {} }).catch(() => undefined)
    // What this device kept for the person goes with them: list columns, live copies, waiting writes and drafts.
    try { forgetSignedInCopies(localStorage) }
    catch { /* storage refused: nothing to clear */ }
    // A full reload, so nothing of the signed-in person's pages stays in memory.
    reloadNuxtApp({ path: '/', persistState: false })
  }
  return { signOut }
}
