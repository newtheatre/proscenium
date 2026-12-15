<!-- Programme planning's card on My account, shown to somebody who has applied: how their latest entry stands. -->
<script setup lang="ts">
import type { MyEntry } from '../../shared/mine'

const props = defineProps<{ headingId: string }>()
const { t } = useT()
const { data } = await useAPI<{ entries: MyEntry[] }>('/api/programme-planning/mine', { key: 'programme-planning:mine' })
const latest = computed(() => data.value?.entries[0])
</script>

<template>
  <AccountCard
    :heading-id="props.headingId"
    :title="t('programme-planning.mine.title')"
    :description="latest ? t('programme-planning.mine.latest', { title: latest.title, state: t(`programme-planning.mine.state.${latest.state}`) }) : undefined"
    to="/account/entries"
    icon="i-lucide-clapperboard"
  />
</template>
