<!-- My works (A2, WK-8): the works credited to me, and at once, without asking anyone, hiding a
     work's image or withdrawing the work. The theatre's staff are told. -->
<script setup lang="ts">
import type { MyWork, TakeDown } from '../../../shared/works'

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const { data, status, error, refresh } = await useAPI<{ works: MyWork[] }>('/api/festival/mine/works', { key: 'festival:works-mine' })
const asking = ref<{ work: MyWork, what: TakeDown } | null>(null)
const busy = ref(false)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)

function ask(work: MyWork, what: TakeDown) {
  refusal.value = null
  asking.value = { work, what }
}

async function takeDown() {
  if (!asking.value) return
  const { work, what } = asking.value
  busy.value = true
  refusal.value = null
  try {
    await $api(`/api/festival/works/${work.id}/take-down` as string, { method: 'POST', body: { what } })
    toast.add({ title: t(`festival.works.mine.done.${what}`, { title: work.title }), color: 'success' })
    asking.value = null
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
  busy.value = false
  await refresh()
}
const open = computed({ get: () => !!asking.value, set: (v) => { if (!v) asking.value = null } })

useSeoMeta({ title: () => t('festival.navigation.works-mine.label') })
</script>

<template>
  <PageFrame
    :title="t('festival.navigation.works-mine.label')"
    :description="t('festival.works.mine.help')"
    :trail="[{ label: t('core.account.title'), to: '/account' }]"
    width="reading"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!data?.works.length"
        icon="i-lucide-frame"
        :title="t('festival.works.mine.none')"
      />
      <RecordList
        v-else
        :label="t('festival.navigation.works-mine.label')"
      >
        <RecordListItem
          v-for="w in data.works"
          :key="w.id"
          :name="w.title"
          :description="w.productionTitle"
        >
          <StatusBadge
            :tone="w.state === 'shown' ? 'success' : 'neutral'"
            :label="t(`festival.works.state.${w.state}`)"
          />
          <template #trailing>
            <UButton
              v-if="w.hasImage && w.imageShown"
              :label="t('festival.works.mine.hide-image')"
              :aria-label="t('festival.works.mine.hide-image-of', { title: w.title })"
              color="neutral"
              variant="outline"
              @click="ask(w, 'hide-image')"
            />
            <UButton
              v-if="w.state === 'shown'"
              :label="t('festival.works.withdraw')"
              :aria-label="t('festival.works.mine.withdraw-work', { title: w.title })"
              variant="outline"
              color="error"
              @click="ask(w, 'withdraw')"
            />
          </template>
        </RecordListItem>
      </RecordList>
    </DataBoundary>
    <UModal
      v-model:open="open"
      :title="asking ? t(`festival.works.mine.ask.${asking.what}`, { title: asking.work.title }) : ''"
      :description="t('festival.works.mine.ask.help')"
    >
      <template
        v-if="refusal"
        #body
      >
        <RefusalNotice :refusal="refusal" />
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton
            :label="t('festival.works.mine.keep')"
            color="neutral"
            variant="ghost"
            @click="asking = null"
          />
          <UButton
            :label="asking ? t(`festival.works.mine.confirm.${asking.what}`) : ''"
            color="error"
            :loading="busy"
            @click="takeDown"
          />
        </div>
      </template>
    </UModal>
  </PageFrame>
</template>
