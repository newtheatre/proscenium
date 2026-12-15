<!-- One body's posts in constitution order (part 5, Committee): who holds each now and until when, who
     takes over next, an empty seat as "Vacant" with "Record a term" inline, "Name hidden" where the
     holder chose not to be named publicly, and "Not listed" where they are unnamed by the theatre's
     default without having answered. Right-click a row for its actions. -->
<script setup lang="ts">
import type { CommitteePost, Holder } from '../../server/committee'
import type { PostRow } from '../../shared/governance'

const props = withDefaults(defineProps<{ posts: CommitteePost[], mayEditPosts: boolean, mayManageTerms: boolean, label: string, /** False on an archived body, which takes no new terms. */ takesTerms?: boolean, flush?: boolean }>(), { takesTerms: true })
const emit = defineEmits<{ record: [post: PostRow], end: [post: PostRow, holder: Holder], edit: [post: PostRow] }>()
const { t } = useT()
const { day } = useDates()

const postTo = (p: PostRow) => `/console/governance/posts/${encodeURIComponent(p.id)}`
const holderLine = (h: Holder) => h.lastDay ? t('governance.committee.holder-until', { name: h.name, date: day(h.lastDay) }) : h.name
function describe(row: CommitteePost): string {
  const held = row.holders.map(holderLine)
  return held.join(' · ') || t('governance.committee.nobody')
}
const incomingLine = (row: CommitteePost) => row.incoming.length
  ? t('governance.committee.then', { names: row.incoming.map(i => t('governance.committee.then-from', { name: i.name, date: day(i.startsOn) })).join(', ') })
  : ''
const recordable = (row: CommitteePost) => props.mayManageTerms && props.takesTerms && !row.post.archived && row.vacancies > 0
const hidden = (row: CommitteePost) => row.holders.some(h => h.hidden)
const notListed = (row: CommitteePost) => row.holders.some(h => h.notListed)

function actionsOf(row: CommitteePost) {
  const items = []
  if (recordable(row)) items.push({ label: t('governance.committee.record'), icon: 'i-lucide-user-plus', onSelect: () => emit('record', row.post) })
  if (props.mayManageTerms) for (const h of row.holders) items.push({ label: t('governance.committee.end-named', { name: h.name }), icon: 'i-lucide-user-minus', onSelect: () => emit('end', row.post, h) })
  if (props.mayEditPosts) items.push({ label: t('governance.committee.edit-post'), icon: 'i-lucide-pencil', onSelect: () => emit('edit', row.post) })
  return items
}
</script>

<template>
  <RecordList
    v-if="posts.length"
    :label="label"
    :flush="flush"
  >
    <RecordListItem
      v-for="row in posts"
      :key="row.post.id"
      :to="postTo(row.post)"
      :name="row.post.name"
      :description="describe(row)"
      :muted="row.post.archived"
      icon="i-lucide-id-card"
    >
      <template
        v-if="row.incoming.length"
        #description
      >
        <span class="block">{{ describe(row) }}</span>
        <span class="block">{{ incomingLine(row) }}</span>
      </template>
      <StatusBadge
        v-if="row.post.archived"
        tone="neutral"
        :label="t('governance.committee.archived')"
      />
      <StatusBadge
        v-else-if="row.vacancies"
        tone="warning"
        :label="row.vacancies === row.post.seats ? t('governance.committee.vacant') : t('governance.committee.seats-free', { count: row.vacancies })"
      />
      <StatusBadge
        v-else-if="hidden(row)"
        tone="neutral"
        :label="t('governance.committee.name-hidden')"
      />
      <StatusBadge
        v-else-if="notListed(row)"
        tone="neutral"
        :label="t('governance.committee.not-listed')"
      />
      <template #trailing>
        <UButton
          v-if="recordable(row)"
          color="neutral"
          variant="outline"
          size="sm"
          :label="t('governance.committee.record')"
          :aria-label="t('governance.committee.record-named', { post: row.post.name })"
          @click="emit('record', row.post)"
        />
        <RowActions
          :items="actionsOf(row)"
          :label="t('governance.committee.actions', { post: row.post.name })"
        />
      </template>
    </RecordListItem>
  </RecordList>
  <EmptyState
    v-else
    icon="i-lucide-id-card"
    :title="t('governance.committee.no-posts.title')"
    :description="t('governance.committee.no-posts.description')"
  />
</template>
