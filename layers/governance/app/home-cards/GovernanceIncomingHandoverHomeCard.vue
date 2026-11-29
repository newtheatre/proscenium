<!-- Your handover on the members' home: packs ready for the incoming holder, opening the pack when
     there is one and Your posts when there are more. -->
<script setup lang="ts">
const props = defineProps<{ count?: number }>()
const { t } = useT()
const { data } = await useAPI<{ handovers: { id: string, state: 'ready' | 'received' }[] }>('/api/governance/mine', { key: 'governance:mine' })
const ready = computed(() => (data.value?.handovers ?? []).filter(p => p.state === 'ready'))
const to = computed(() => ready.value.length === 1 ? `/account/posts/handover/${ready.value[0]!.id}` : '/account/posts')
</script>

<template>
  <GovernanceHomeCardBody
    :text="t('governance.home-cards.incoming', { count: props.count ?? 0 })"
    :to="to"
    :action="t(ready.length === 1 ? 'governance.home-cards.incoming-action' : 'governance.home-cards.incoming-action-many')"
  />
</template>
