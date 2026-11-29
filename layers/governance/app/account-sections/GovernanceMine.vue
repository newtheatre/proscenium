<!-- Governance's card on My account, shown only to somebody who has held a post: what they hold now. -->
<script setup lang="ts">
import type { MyTerm } from '../../shared/governance'

const props = defineProps<{ headingId: string }>()
const { t } = useT()
const { data } = await useAPI<{ terms: MyTerm[] }>('/api/governance/mine', { key: 'governance:mine' })
const now = computed(() => (data.value?.terms ?? []).filter(x => x.state === 'in-office').map(x => x.postName))
</script>

<template>
  <AccountCard
    :heading-id="props.headingId"
    :title="t('governance.navigation.mine.label')"
    :description="now.length ? now.join(', ') : t('governance.mine.none-now')"
    to="/account/posts"
    icon="i-lucide-landmark"
  />
</template>
