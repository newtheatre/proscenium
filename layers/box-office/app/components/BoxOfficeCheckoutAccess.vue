<!-- The access scheme on Check and pay (BO-19): a member is told whether front of house will see the
     kinds of help they need on the night, with the switch in My account; anyone else is pointed to the scheme. -->
<script setup lang="ts">
const { t } = useT()
const { state, name } = useAccessAtCheckout()
const to = computed(() => state.value === 'apply' ? '/account/access/apply' : '/account/access')
</script>

<template>
  <UAlert
    v-if="state"
    color="neutral"
    variant="subtle"
    icon="i-lucide-accessibility"
    :title="t(`box-office.basket.access.${state}.title`, { scheme: name })"
    :description="t(`box-office.basket.access.${state}.body`, { scheme: name })"
    :actions="[{ label: t(`box-office.basket.access.${state}.link`, { scheme: name }), to, color: 'neutral', variant: 'link' }]"
  />
</template>
