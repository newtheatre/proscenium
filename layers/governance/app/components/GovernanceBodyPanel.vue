<!-- A body's settings (part 5, Committee), in a panel beside the Committee list, which replaced the
     body's own page: its line, how many posts and free seats, whether the public page shows it, and
     Edit, Archive or Restore. Archiving offers Undo. -->
<script setup lang="ts">
import type { CommitteePost } from '../../server/committee'
import type { BodyRow } from '../../shared/governance'

const props = defineProps<{ body: BodyRow | null, posts: CommitteePost[] }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ changed: [] }>()
const { t } = useT()
const editing = ref(false)
const changed = async () => { emit('changed') }
const archiving = useArchiving(() => `/api/governance/bodies/${encodeURIComponent(props.body?.id ?? '')}`, () => props.body?.name ?? '', changed)
const archive = computed(() => props.body ? archiving.item(props.body.archived) : null)
const facts = computed(() => {
  const live = props.posts.filter(p => !p.post.archived)
  return [
    { label: t('governance.body-record.posts'), value: String(live.length) },
    { label: t('governance.body-record.seats-free'), value: String(live.reduce((n, p) => n + p.vacancies, 0)) },
    { label: t('governance.body-record.public'), value: t(props.body?.listed ? 'governance.body-record.listed' : 'governance.body-record.not-listed') },
  ]
})
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="body ? t('governance.body-panel.title', { body: body.name }) : ''"
    :description="body?.description ?? undefined"
  >
    <template #body>
      <div
        v-if="body"
        class="space-y-4"
      >
        <RefusalNotice :refusal="archiving.refusal.value" />
        <StatusBadge
          v-if="body.archived"
          tone="neutral"
          :label="t('governance.committee.archived')"
        />
        <FactStrip :facts="facts" />
        <div class="flex flex-wrap gap-2">
          <UButton
            v-if="!body.archived"
            color="neutral"
            variant="outline"
            icon="i-lucide-pencil"
            :label="t('governance.body-record.edit')"
            @click="editing = true"
          />
          <UButton
            v-if="archive"
            color="neutral"
            variant="outline"
            :icon="archive.icon"
            :label="archive.label"
            @click="archive.onSelect"
          />
        </div>
      </div>
    </template>
  </USlideover>
  <GovernanceBodyDialog
    v-if="body"
    v-model:open="editing"
    :body="body"
    @saved="changed"
  />
</template>
