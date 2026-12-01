<!-- Training's card on My account (TR-07), shown only to somebody who has held a training record:
     the courses held now, and a word when one lapses soon or has lapsed. It opens My training (M5). -->
<script setup lang="ts">
import type { RecordView } from '../../server/progress'

const props = defineProps<{ headingId: string }>()
const { t } = useT()
const { data } = await useAPI<{ records: RecordView[] }>('/api/training/me/records', { key: 'training:me:records' })
// The latest record per course: one a later version replaced says nothing now.
const latest = computed(() => (data.value?.records ?? []).filter(r => r.standing !== 'superseded'))
const held = computed(() => latest.value.filter(r => r.standing === 'current' || r.standing === 'expiring'))
const count = (standing: RecordView['standing']) => latest.value.filter(r => r.standing === standing).length
const status = computed(() => count('expiring')
  ? { tone: 'warning' as const, label: t('training.account.expiring', { count: count('expiring') }) }
  : count('lapsed') ? { tone: 'danger' as const, label: t('training.account.lapsed', { count: count('lapsed') }) } : undefined)
</script>

<template>
  <AccountCard
    :heading-id="props.headingId"
    :title="t('training.navigation.home.label')"
    :description="held.length ? held.map(r => r.courseTitle).join(', ') : t('training.account.none-now')"
    :status="status"
    to="/members/training/mine"
    icon="i-lucide-graduation-cap"
  />
</template>
