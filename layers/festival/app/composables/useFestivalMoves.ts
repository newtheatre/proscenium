// A festival's next step in its life cycle (FS-2 to FS-5), for the page's primary action: what it is,
// why it is not ready yet, and doing it after the confirmation names what the public will see.
import type { FestivalView } from '../../shared/festival'

type Move = 'announce' | 'withdraw' | 'archive' | 'restore'

export function useFestivalMoves(festival: Ref<FestivalView | null | undefined>, refresh: () => Promise<unknown>) {
  const { t } = useT()
  const { confirm } = useConfirm()
  const { send } = useFestivalSave(() => festival.value?.id ?? '', refresh)

  const next = computed<Move | null>(() => {
    const f = festival.value
    if (!f?.may.manage) return null
    if (f.state === 'draft') return 'announce'
    if (f.state === 'archived') return f.season.state === 'archived' ? null : 'restore'
    if (f.over) return 'archive'
    return f.started ? null : 'withdraw'
  })

  const hint = computed(() => {
    const f = festival.value
    if (next.value !== 'announce' || !f) return undefined
    if (f.season.state !== 'published') return t('festival.announce.season-hint')
    return f.days.length ? undefined : t('festival.announce.days-hint')
  })

  const primary = computed(() => next.value ? { label: t(`festival.${next.value}.button`), icon: `i-lucide-${ICONS[next.value]}`, hint: hint.value } : undefined)

  async function run(): Promise<void> {
    const f = festival.value
    if (!f || !next.value || hint.value) return
    const move = next.value
    const ok = await confirm({ verb: t(`festival.${move}.verb`), thing: f.season.name, consequence: t(`festival.${move}.consequence`), button: t(`festival.${move}.button`), tone: move === 'withdraw' ? 'danger' : 'primary' })
    if (ok) await send(`/${move}`, 'POST', {}, t(`festival.${move}.done`, { name: f.season.name }))
  }

  const removable = computed(() => !!festival.value?.may.manage && festival.value.state === 'draft' && festival.value.announcedAt === null)

  async function remove(): Promise<void> {
    const f = festival.value
    if (!f || !await confirm({ verb: t('festival.remove.verb'), thing: f.season.name, consequence: t('festival.remove.consequence'), button: t('festival.remove.button') })) return
    if (await send('', 'DELETE', {}, t('festival.remove.done', { name: f.season.name }))) await navigateTo('/console/festival')
  }

  return { primary, run, removable, remove }
}

const ICONS: Record<Move, string> = { announce: 'megaphone', withdraw: 'eye-off', archive: 'archive', restore: 'rotate-ccw' }
