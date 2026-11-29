// A ballot paper being filled in (screen 6): the choices for each contest, which contest a phone is
// showing, the review step, and casting it once. Any contest may be left blank (B2).
import type { Paper } from '../../shared/views'

export function useBallot(paper: () => Paper | null | undefined, electionId: () => string) {
  const { $api } = useNuxtApp()
  const { refusalOf } = useElectionWords()
  const choices = ref<Record<string, string[]>>({})
  const step = ref(0)
  const reviewing = ref(false)
  const receipt = ref<string | null>(null)
  const cast = ref(false)
  const refusal = ref<ReturnType<typeof refusalOf> | null>(null)
  const contests = computed(() => paper()?.contests ?? [])

  const chosen = (contestId: string) => choices.value[contestId] ?? []
  function choose(contestId: string, list: string[]) {
    choices.value = { ...choices.value, [contestId]: list }
  }
  function next() {
    if (step.value < contests.value.length - 1) step.value++
    else reviewing.value = true
  }
  function back() {
    if (reviewing.value) reviewing.value = false
    else if (step.value > 0) step.value--
  }
  function change(index: number) {
    step.value = index
    reviewing.value = false
  }

  /** Not kit-idempotent (B5): a retry is refused by the register, so the button is pressed once. */
  async function castPaper() {
    refusal.value = null
    try {
      const ballots = contests.value.map(c => ({ contestId: c.contestId, choices: chosen(c.contestId) }))
      const answer = await $api<{ receipt: string | null }>(`/api/elections/${encodeURIComponent(electionId())}/vote`, { method: 'POST', body: { ballots } })
      receipt.value = answer.receipt
      cast.value = true
      choices.value = {}
    }
    catch (error) {
      refusal.value = refusalOf(error)
    }
  }

  return { contests, choices, chosen, choose, step, reviewing, next, back, change, castPaper, cast, receipt, refusal }
}
