// The two buttons on the manage page and its "Email me a link to my lists" (COM-07, COM-09).
import type { Ref } from 'vue'

export type ManageAction = 'leave' | 'stop-all'

export function useManageLink(path: Ref<string>) {
  const { $api } = useNuxtApp()
  const done = ref<ManageAction | null>(null)
  const linkSent = ref(false)
  async function act(action: ManageAction) {
    await $api(path.value, { method: 'POST', body: { action } })
    done.value = action
  }
  async function sendLink() {
    await $api(`${path.value}/preferences-link`, { method: 'POST', body: {} }).catch(() => null)
    linkSent.value = true
  }
  return { done, linkSent, act, sendLink }
}
