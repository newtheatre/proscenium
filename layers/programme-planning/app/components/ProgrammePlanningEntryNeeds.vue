<!-- Screen 6, rule W8: what the entry needs from a space. A required need the space lacks warns on the
     board; a preferred one is a note. -->
<script setup lang="ts">
import type { EntryDetail, NeedLevel } from '../../shared/entry'

const props = defineProps<{ needs: EntryDetail['needs'], options: EntryDetail['needOptions'], manage: boolean }>()
const emit = defineEmits<{ save: [needs: { termId: string, level: NeedLevel }[]] }>()
const { t } = useT()
const picked = (level: NeedLevel) => props.needs.filter(n => n.level === level).map(n => n.termId)
const required = ref<string[]>([])
const preferred = ref<string[]>([])
watch(() => props.needs, () => {
  required.value = picked('required')
  preferred.value = picked('preferred')
}, { immediate: true })
const changed = computed(() => required.value.join() !== picked('required').join() || preferred.value.join() !== picked('preferred').join())
const left = (taken: string[]) => props.options.filter(o => !taken.includes(o.id))
const labels = (level: NeedLevel) => props.needs.filter(n => n.level === level).map(n => n.label).join(', ')

function save() {
  emit('save', [...required.value.map(termId => ({ termId, level: 'required' as const })), ...preferred.value.map(termId => ({ termId, level: 'preferred' as const }))])
}
</script>

<template>
  <PageSection
    :title="t('programme-planning.entry-page.needs')"
    :description="t('programme-planning.entry-page.needs-help')"
  >
    <div
      v-if="manage"
      class="grid gap-4 sm:grid-cols-2"
    >
      <UFormField :label="t('programme-planning.entry-page.needs-required')">
        <USelectMenu
          v-model="required"
          :items="left(preferred)"
          value-key="id"
          label-key="label"
          multiple
          :placeholder="t('programme-planning.entry-page.needs-none')"
        />
      </UFormField>
      <UFormField :label="t('programme-planning.entry-page.needs-preferred')">
        <USelectMenu
          v-model="preferred"
          :items="left(required)"
          value-key="id"
          label-key="label"
          multiple
          :placeholder="t('programme-planning.entry-page.needs-none')"
        />
      </UFormField>
    </div>
    <dl
      v-else
      class="grid gap-2 text-sm sm:grid-cols-2"
    >
      <div>
        <dt class="text-muted">
          {{ t('programme-planning.entry-page.needs-required') }}
        </dt>
        <dd>{{ labels('required') || t('programme-planning.entry-page.needs-none') }}</dd>
      </div>
      <div>
        <dt class="text-muted">
          {{ t('programme-planning.entry-page.needs-preferred') }}
        </dt>
        <dd>{{ labels('preferred') || t('programme-planning.entry-page.needs-none') }}</dd>
      </div>
    </dl>
    <template
      v-if="manage"
      #footer
    >
      <UButton
        :label="t('programme-planning.entry-page.needs-save')"
        :disabled="!changed"
        loading-auto
        @click="save"
      />
    </template>
  </PageSection>
</template>
