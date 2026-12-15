<!-- Fundraising's card on My account, shown only to a donor: how many gifts, and whether Gift Aid is on them. -->
<script setup lang="ts">
import { declarationInForce } from '../../shared/giving'

const props = defineProps<{ headingId: string }>()
const { t } = useT()
const { data } = await useAPI<{ gifts: unknown[], declarations: { endsOn: string | null, kind: string }[], today: string }>('/api/fundraising/mine', { key: 'fundraising:mine' })
const inForce = computed(() => !!data.value && !!declarationInForce(data.value.declarations, data.value.today))
</script>

<template>
  <AccountCard
    :heading-id="props.headingId"
    :title="t('fundraising.navigation.mine.label')"
    :description="t('fundraising.mine.card', { count: data?.gifts.length ?? 0 })"
    to="/account/giving"
    icon="i-lucide-hand-heart"
    :status="inForce ? { tone: 'success', label: t('fundraising.mine.gift-aid-on') } : undefined"
  />
</template>
