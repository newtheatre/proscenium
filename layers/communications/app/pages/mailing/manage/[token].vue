<!-- S15 Manage (COM-07, COM-09): the one list a manage link names, with "Leave this list" and "Stop all
     mailings" on buttons, never on opening. Names no person or address. -->
<script setup lang="ts">
import type { ManageView } from '../../../../shared/views'

definePageMeta({ key: 'communications-manage' })
const { t } = useT()
const route = useRoute()
const path = computed(() => `/api/communications/manage/${encodeURIComponent(String(route.params.token))}`)
const { data, status, error, refresh } = await useAPI<ManageView>(() => path.value, { key: `communications:manage:${String(route.params.token)}` })
useHead({ meta: [{ name: 'referrer', content: 'no-referrer' }] })
useSeoMeta({ title: () => t('communications.manage.title'), robots: 'noindex' })
const { done, linkSent, refusal, act, sendLink } = useManageLink(path)
</script>

<template>
  <PageFrame
    :title="t('communications.manage.title')"
    width="reading"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: view }">
        <div class="space-y-6">
          <template v-if="done">
            <p>{{ t(`communications.manage.done.${done}`, { list: view.list }) }}</p>
          </template>
          <template v-else>
            <p>{{ t(view.state === 'unsubscribed' ? 'communications.manage.left-already' : 'communications.manage.body', { list: view.list }) }}</p>
            <RefusalNotice :refusal="refusal" />
            <div class="flex flex-wrap gap-3">
              <UButton
                v-if="view.state !== 'unsubscribed'"
                size="xl"
                class="justify-center max-sm:w-full"
                loading-auto
                :label="t('communications.manage.leave')"
                @click="act('leave')"
              />
              <UButton
                size="xl"
                variant="outline"
                class="justify-center max-sm:w-full"
                loading-auto
                :label="t('communications.manage.stop-all')"
                @click="act('stop-all')"
              />
            </div>
          </template>
          <PageSection :title="t('communications.manage.more-title')">
            <p v-if="linkSent">
              {{ t('communications.manage.link-sent') }}
            </p>
            <template v-else>
              <p class="text-sm text-muted">
                {{ t(done ? 'communications.manage.mistake' : 'communications.manage.more-body') }}
              </p>
              <UButton
                variant="outline"
                loading-auto
                :label="t('communications.manage.send-link')"
                @click="sendLink"
              />
            </template>
          </PageSection>
        </div>
      </template>
    </DataBoundary>
  </PageFrame>
</template>
