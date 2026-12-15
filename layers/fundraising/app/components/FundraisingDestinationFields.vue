<!-- Where a gift goes (D4): a fund, or a campaign, which takes its fund. Used when a gift is recorded
     and when one is moved. -->
<script setup lang="ts">
const props = defineProps<{ funds: { id: string, name: string }[], campaigns: { id: string, title: string, fund: string }[] }>()
const to = defineModel<'fund' | 'campaign'>('to', { required: true })
const fundId = defineModel<string>('fundId', { required: true })
const campaignId = defineModel<string>('campaignId', { required: true })
const { t } = useT()
const toItems = computed(() => (['fund', 'campaign'] as const).map(value => ({ value, label: t(`fundraising.correct.to.${value}`) })))
const fundItems = computed(() => props.funds.map(f => ({ value: f.id, label: f.name })))
const campaignItems = computed(() => props.campaigns.map(c => ({ value: c.id, label: c.title, description: c.fund })))
</script>

<template>
  <UFormField name="to">
    <URadioGroup
      v-model="to"
      :items="toItems"
      orientation="horizontal"
    />
  </UFormField>
  <UFormField
    v-if="to === 'fund'"
    name="fundId"
    :label="t('fundraising.correct.fund')"
    required
  >
    <USelect
      v-model="fundId"
      :items="fundItems"
    />
  </UFormField>
  <UFormField
    v-else
    name="campaignId"
    :label="t('fundraising.correct.campaign')"
    :help="t('fundraising.correct.campaign-help')"
    required
  >
    <USelectMenu
      v-model="campaignId"
      :items="campaignItems"
      value-key="value"
    />
  </UFormField>
</template>
