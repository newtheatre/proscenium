<!-- The declaration's own words (the gift-aid policy's declaration section), so the donor reads the
     version their declaration records. -->
<script setup lang="ts">
interface PolicyPage { sections: { id: string, path: string }[] }

const { t } = useT()
const { data } = await useAPI<PolicyPage>('/api/core/policies/gift-aid', { key: 'core:policy:gift-aid' })
const path = computed(() => data.value?.sections.find(s => s.id === 'declaration')?.path)
const { data: body } = await useAsyncData('fundraising:gift-aid-wording', () => path.value ? queryCollection('policies').path(path.value).first() : Promise.resolve(null), { watch: [path] })
</script>

<template>
  <div class="space-y-2 text-sm [&_p]:my-2 [&_p]:leading-normal">
    <ContentRenderer
      v-if="body"
      :value="body"
    />
    <ULink
      to="/policies/gift-aid"
      target="_blank"
      class="text-primary"
    >
      {{ t('fundraising.gift-aid.read-declaration') }}
    </ULink>
  </div>
</template>
