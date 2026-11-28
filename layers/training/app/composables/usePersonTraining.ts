// K6's state: one person's training as the console reads it, and which dialogue is open.
import type { RowStanding } from '../../server/console-people'
import type { EvidenceView } from '../../server/evidence'

export interface PersonTraining {
  name: string | null
  competencies: { id: string, title: string, until: number | null, heldBy: string | null }[]
  records: { id: string, courseId: string, courseTitle: string, origin: string, awardedAt: number, expiresAt: number | null, standing: RowStanding, revoke: boolean }[]
  inProgress: { courseId: string, title: string, done: number, of: number }[]
  evidence: EvidenceView[]
  awardable: { value: string, label: string, expires: boolean }[]
  self: boolean
}
type TrainingRecordRow = PersonTraining['records'][number]

export function usePersonTraining(accountId: Ref<string>) {
  const { t } = useT()
  const { day } = useDates()
  const { data, status, error, refresh } = useAPI<PersonTraining>(() => `/api/training/people/${encodeURIComponent(accountId.value)}/training`, { key: `training:person:${accountId.value}` })
  const awarding = ref(false)
  const revoking = ref<TrainingRecordRow | null>(null)
  const name = computed(() => data.value?.name ?? t('training.records-list.unnamed'))
  const mayAward = computed(() => !!data.value && !data.value.self && data.value.awardable.length > 0)
  const recordLine = (r: TrainingRecordRow) => r.expiresAt === null
    ? t('training.person.awarded-no-expiry', { awarded: day(r.awardedAt) })
    : t('training.person.awarded-until', { awarded: day(r.awardedAt), expires: day(r.expiresAt) })
  const competencyLine = (c: PersonTraining['competencies'][number]) => [c.until === null ? t('training.person.no-end') : t('training.person.until', { date: day(c.until) }), c.heldBy ? t('training.person.through', { route: c.heldBy }) : null].filter(Boolean).join(', ')
  const revokeItems = (r: TrainingRecordRow) => [[{ label: t('training.person.revoke'), icon: 'i-lucide-ban', color: 'error' as const, onSelect: () => { revoking.value = r } }]]
  return { data, status, error, refresh, awarding, revoking, name, mayAward, recordLine, competencyLine, revokeItems }
}
