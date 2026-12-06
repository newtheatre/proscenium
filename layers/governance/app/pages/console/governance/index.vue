<!-- Committee (part 5): the screen a secretary opens in August. Each body with its posts in order, who
     holds each and until when, what is empty, and whose name is not shown publicly. -->
<script setup lang="ts">
import type { CommitteeBody } from '../../../../server/committee'

definePageMeta({ layout: 'console' })

const { t } = useT()
const { data, status, error, refresh } = await useAPI<{ bodies: CommitteeBody[], mayManageBodies: boolean }>('/api/governance/committee', { key: 'governance:committee' })
const dialogs = useTemplateRef('dialogs')
const creatingBody = ref(false)
const bodyTo = (id: string) => `/console/governance/bodies/${encodeURIComponent(id)}`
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
                color="neutral"
                variant="ghost"
                :to="bodyTo(b.body.id)"
                :label="t('governance.committee.open-body')"
                :aria-label="t('governance.committee.open-body-named', { body: b.body.name })"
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
        </div>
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
