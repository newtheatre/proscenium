<!-- Screen 6: the collections an entry is in. Before it has a production they are its own; after, the
     production's, changed there. -->
<script setup lang="ts">
import type { EntryDetail } from '../../shared/entry'

const props = defineProps<{ collections: EntryDetail['collections'], options: EntryDetail['collectionOptions'], manage: boolean, productionId: string | null }>()
const emit = defineEmits<{ save: [collectionIds: string[]] }>()
const { t } = useT()
const editable = computed(() => props.manage && !props.productionId)
const picked = ref<string[]>([])
watch(() => props.collections, () => {
  picked.value = props.collections.map(c => c.id)
}, { immediate: true })
const changed = computed(() => picked.value.join() !== props.collections.map(c => c.id).join())
</script>

<template>
  <PageSection
    :title="t('programme-planning.entry-page.collections')"
    :description="t(productionId ? 'programme-planning.entry-page.collections-production' : 'programme-planning.entry-page.collections-help')"
  >
    <UFormField
      v-if="editable"
      :label="t('programme-planning.entry-page.collections')"
    >
      <USelectMenu
        v-model="picked"
        :items="options"
        value-key="id"
        label-key="label"
        multiple
        :placeholder="t('programme-planning.entry-page.collections-none')"
      />
    </UFormField>
    <p
      v-else
      class="text-sm"
    >
      {{ collections.map(c => c.label).join(', ') || t('programme-planning.entry-page.collections-none') }}
    </p>
    <template
      v-if="editable"
      #footer
    >
      <UButton
        :label="t('programme-planning.entry-page.collections-save')"
        :disabled="!changed"
        loading-auto
        @click="emit('save', picked)"
      />
    </template>
  </PageSection>
</template>
