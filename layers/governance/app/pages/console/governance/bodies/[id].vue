<!-- Body (part 5): one body's posts in constitution order, with who holds each. "New post" is the main
     action; editing and archiving the body are in the menu. An archived body takes no new terms. -->
<script setup lang="ts">
import type { CommitteeBody } from '../../../../../server/committee'

definePageMeta({ layout: 'console' })

type BodyView = CommitteeBody & { mayManageBody: boolean }

const { t } = useT()
const route = useRoute()
const id = computed(() => String(route.params.id))
const path = computed(() => `/api/governance/bodies/${encodeURIComponent(id.value)}`)
const { data, status, error, refresh } = await useAPI<BodyView>(() => path.value, { key: `governance:body:${id.value}` })
const dialogs = useTemplateRef('dialogs')
const editing = ref(false)
const archiving = useArchiving(() => path.value, () => data.value?.body.name ?? '', refresh)
const trail = computed(() => [{ label: t('governance.navigation.committee.label'), to: '/console/governance' }])
const tabs = computed(() => [{ id: 'posts', label: t('governance.body-record.tab.posts') }])
const primary = computed(() => data.value?.mayEditPosts && !data.value.body.archived ? { label: t('governance.committee.new-post'), icon: 'i-lucide-plus' } : undefined)
const actions = computed(() => data.value?.mayManageBody
  ? [[{ label: t('governance.body-record.edit'), icon: 'i-lucide-pencil', onSelect: () => { editing.value = true } }], [archiving.item(data.value.body.archived)]]
  : [])
const summary = computed(() => {
  const posts = (data.value?.posts ?? []).filter(p => !p.post.archived)
  return [
    { label: t('governance.body-record.posts'), value: String(posts.length) },
    { label: t('governance.body-record.seats-free'), value: String(posts.reduce((n, p) => n + p.vacancies, 0)) },
    { label: t('governance.body-record.public'), value: t(data.value?.body.listed ? 'governance.body-record.listed' : 'governance.body-record.not-listed') },
  ]
})
const recordStatus = computed(() => data.value?.body.archived ? { label: t('governance.committee.archived'), tone: 'neutral' as const } : undefined)
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: d }">
      <PageRecord
        :title="d.body.name"
        :status="recordStatus"
        :primary="primary"
        :actions="actions"
        :summary="summary"
        record-type="governance.body"
        :record-id="d.body.id"
        :tabs="tabs"
        :trail="trail"
        @primary="dialogs?.add(d.body.id)"
      >
        <template #tab-posts>
          <div class="space-y-4">
            <RefusalNotice :refusal="archiving.refusal.value" />
            <p
              v-if="d.body.description"
              class="text-muted"
            >
              {{ d.body.description }}
            </p>
            <GovernancePostRows
              :posts="d.posts"
              :label="d.body.name"
              :may-edit-posts="d.mayEditPosts"
              :may-manage-terms="d.mayManageTerms"
              :takes-terms="!d.body.archived"
              @record="p => dialogs?.record(p)"
              @end="(p, h) => dialogs?.end(p, h)"
              @edit="p => dialogs?.edit(p)"
            />
          </div>
        </template>
      </PageRecord>
      <GovernanceBodyDialog
        v-model:open="editing"
        :body="d.body"
        @saved="refresh()"
      />
      <GovernancePostDialogs
        ref="dialogs"
        @saved="refresh()"
      />
    </template>
  </DataBoundary>
</template>
