// PD-42: what the chosen position needs that the chosen person lacks, asked again on each change. A warning only.
import type { Ref } from 'vue'
import type { PositionRow, TrainingGap } from '../../shared/productions'

export function useTrainingWarning(productionId: () => string, accountId: Ref<string | undefined>, position: Ref<PositionRow | undefined>) {
  const { $api } = useNuxtApp()
  const gaps = ref<TrainingGap[]>([])
  watch([accountId, position], async ([account, pos]) => {
    gaps.value = []
    if (!account || !pos?.requirements.length) return
    try {
      const r = await $api<{ gaps: TrainingGap[] }>(`/api/productions/${encodeURIComponent(productionId())}/team/training`, { query: { accountId: account, positionId: pos.id } })
      if (account === accountId.value && pos.id === position.value?.id) gaps.value = r.gaps
    }
    catch {
      gaps.value = []
    }
  }, { immediate: true })
  return gaps
}
