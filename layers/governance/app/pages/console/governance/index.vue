<!-- Committee (part 5): the screen a secretary opens in August. Each body with its posts in order, who
     holds each and until when, who takes over next, what is empty, and whose name is not shown
     publicly. A body's settings open in a side panel (`?body=<id>`); archived bodies fold away below. -->
<script setup lang="ts">
import type { CommitteeBody } from '../../../../server/committee'
import type { BodyRow } from '../../../../shared/governance'

definePageMeta({ layout: 'console' })

const { t } = useT()
const route = useRoute()
const { data, status, error, refresh } = await useAPI<{ bodies: CommitteeBody[], archived: BodyRow[], mayManageBodies: boolean }>('/api/governance/committee', { key: 'governance:committee' })
const dialogs = useTemplateRef('dialogs')
const creatingBody = ref(false)
const showArchived = ref(false)
const settingsOf = ref<string | null>(typeof route.query.body === 'string' ? route.query.body : null)
const settingsOpen = computed({ get: () => !!settingsOf.value && !!data.value?.mayManageBodies, set: (v) => { if (!v) settingsOf.value = null } })
const panelBody = computed(() => {
  const d = data.value
  return d?.bodies.find(b => b.body.id === settingsOf.value)?.body ?? d?.archived.find(b => b.id === settingsOf.value) ?? null
})
const panelPosts = computed(() => data.value?.bodies.find(b => b.body.id === settingsOf.value)?.posts ?? [])
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: d }">
      <PageFrame :title="t('governance.navigation.committee.label')">
        <template #primary>
          <UButton
            v-if="d.mayManageBodies"
            icon="i-lucide-plus"
            :label="t('governance.committee.new-body')"
            @click="creatingBody = true"
          />
        </template>
        <div class="space-y-6">
          <EmptyState
            v-if="!d.bodies.length"
            icon="i-lucide-landmark"
            :title="t('governance.committee.none.title')"
            :description="t('governance.committee.none.description')"
          />
          <PageSection
            v-for="b in d.bodies"
            :key="b.body.id"
            :title="b.body.name"
            :description="b.body.description ?? undefined"
          >
            <template #actions>
              <UButton
                v-if="b.mayEditPosts"
                color="neutral"
                variant="outline"
                icon="i-lucide-plus"
                :label="t('governance.committee.new-post')"
                :aria-label="t('governance.committee.new-post-in', { body: b.body.name })"
                @click="dialogs?.add(b.body.id)"
              />
              <UButton
                v-if="d.mayManageBodies"
                color="neutral"
                variant="ghost"
                icon="i-lucide-settings-2"
                :label="t('governance.body-panel.open')"
                :aria-label="t('governance.body-panel.open-named', { body: b.body.name })"
                @click="settingsOf = b.body.id"
              />
            </template>
            <GovernancePostRows
              :posts="b.posts"
              :label="b.body.name"
              flush
              :may-edit-posts="b.mayEditPosts"
              :may-manage-terms="b.mayManageTerms"
              @record="p => dialogs?.record(p)"
              @end="(p, h) => dialogs?.end(p, h)"
              @edit="p => dialogs?.edit(p)"
            />
          </PageSection>
          <CollapsibleDivider
            v-model:open="showArchived"
            :label="t('governance.body-panel.archived-divider')"
            :count="d.archived.length"
          />
          <RecordList
            v-if="showArchived && d.archived.length"
            :label="t('governance.body-panel.archived-divider')"
          >
            <RecordListItem
              v-for="b in d.archived"
              :key="b.id"
              icon="i-lucide-landmark"
              :name="b.name"
              :description="b.description ?? undefined"
              muted
              @select="settingsOf = b.id"
            />
          </RecordList>
        </div>
        <GovernanceBodyPanel
          v-model:open="settingsOpen"
          :body="panelBody"
          :posts="panelPosts"
          @changed="refresh()"
        />
        <GovernanceBodyDialog
          v-model:open="creatingBody"
          @saved="refresh()"
        />
        <GovernancePostDialogs
          ref="dialogs"
          @saved="refresh()"
        />
      </PageFrame>
    </template>
  </DataBoundary>
</template>
