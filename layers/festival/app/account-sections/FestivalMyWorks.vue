<!-- Festival's card on My account, shown only to an artist with a linked work (A2). -->
<script setup lang="ts">
import type { MyWork } from '../../shared/works'

const props = defineProps<{ headingId: string }>()
const { t } = useT()
const { data } = await useAPI<{ works: MyWork[] }>('/api/festival/mine/works', { key: 'festival:works-mine' })
const titles = computed(() => (data.value?.works ?? []).map(w => w.title))
</script>

<template>
  <AccountCard
    :heading-id="props.headingId"
    :title="t('festival.navigation.works-mine.label')"
    :description="titles.length ? titles.join(', ') : t('festival.works.mine.none')"
    to="/account/works"
    icon="i-lucide-frame"
  />
</template>
