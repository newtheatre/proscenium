<!-- The preferences page (S15, COM-07): the lists for one address on one side and the open ones it could
     join. Saved once, all together; the link then stops working. -->
<script setup lang="ts">
import type { PreferencesView } from '../../../../shared/views'

definePageMeta({ key: 'communications-preferences' })
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const route = useRoute()
const path = computed(() => `/api/communications/preferences/${encodeURIComponent(String(route.params.token))}`)
const { data, status, error, refresh } = await useAPI<PreferencesView>(() => path.value, { key: `communications:preferences:${String(route.params.token)}` })
useHead({ meta: [{ name: 'referrer', content: 'no-referrer' }] })
useSeoMeta({ title: () => t('communications.preferences.title'), robots: 'noindex' })

const chosen = ref<Record<string, boolean>>({})
watch(data, (view) => {
  chosen.value = Object.fromEntries((view?.lists ?? []).map(l => [l.listId, l.on]))
}, { immediate: true })
const saved = ref(false)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)

async function save() {
  refusal.value = null
  const changes = (data.value?.lists ?? []).filter(l => chosen.value[l.listId] !== l.on).map(l => ({ listId: l.listId, on: !!chosen.value[l.listId] }))
  try {
    await $api(path.value, { method: 'POST', body: { changes } })
    saved.value = true
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
</script>

<template>
  <PageFrame
    :title="t('communications.preferences.title')"
    width="reading"
  >
    <p v-if="saved">
      {{ t('communications.preferences.saved') }}
    </p>
    <DataBoundary
      v-else
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: view }">
        <div class="space-y-6">
          <p>{{ t('communications.preferences.body') }}</p>
          <EmptyState
            v-if="!view.lists.length"
            icon="i-lucide-mail"
            :title="t('communications.preferences.none')"
          />
          <div
            v-else
            class="space-y-4"
          >
            <UCheckbox
              v-for="line in view.lists"
              :key="line.listId"
              v-model="chosen[line.listId]"
              :label="line.name"
              :description="line.wording ?? line.description ?? undefined"
            />
          </div>
          <RefusalNotice :refusal="refusal" />
          <UButton
            size="xl"
            class="justify-center max-sm:w-full"
            loading-auto
            :label="t('communications.preferences.save')"
            @click="save"
          />
        </div>
      </template>
    </DataBoundary>
  </PageFrame>
</template>
