<!-- Finding entries by the name on them (V19), for a request to be taken off the list when the
     reference is not known. Each match can be removed; nothing here lists the whole list. -->
<script setup lang="ts">
import { z } from 'zod'

interface Match { id: string, name: string, endsOn: string | null, claimed: boolean }

const props = defineProps<{ base: string }>()
const emit = defineEmits<{ removed: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { day } = useDates()
const toast = useToast()
const { confirm } = useConfirm()

const name = ref('')
const matches = ref<Match[] | null>(null)
const schema = z.object({ name: z.string().trim().min(2).max(100) }) // not-policy: the route's bounds
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
async function search() {
  refusal.value = null
  try {
    matches.value = (await $api<{ entries: Match[] }>(`${props.base}/entries/search` as string, { method: 'POST', body: { name: name.value } })).entries
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
watch(name, () => {
  matches.value = null
  refusal.value = null
})
function describe(m: Match): string {
  return [
    m.endsOn ? t('membership.screens.list.ends-on-date', { date: day(m.endsOn) }) : t('membership.screens.list.no-end'),
    m.claimed ? t('membership.screens.list.claimed') : '',
  ].filter(Boolean).join(' · ')
}
async function remove(m: Match) {
  if (!(await confirm({ verb: t('membership.screens.list.verb-remove'), thing: m.name, consequence: t(m.claimed ? 'membership.screens.list.confirm-remove-claimed' : 'membership.screens.list.confirm-remove'), button: t('membership.screens.list.remove-entry') }))) return
  try {
    await $api(`${props.base}/entries/${m.id}/remove` as string, { method: 'POST', body: {} })
    toast.add({ title: t('membership.screens.list.entry-removed'), color: 'success' })
    matches.value = matches.value?.filter(x => x.id !== m.id) ?? null
    emit('removed')
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, description: toRefusal(e).remedy, color: 'error' })
  }
}
</script>

<template>
  <PageSection
    :title="t('membership.screens.list.find-name')"
    :description="t('membership.screens.list.find-name-help')"
  >
    <UForm
      :state="{ name }"
      :schema="schema"
      novalidate
      @submit="search"
    >
      <UFormField
        name="name"
        :label="t('membership.screens.list.holder-name')"
        :error="refusal?.reason"
      >
        <UFieldGroup class="w-full">
          <UInput
            v-model="name"
            maxlength="100"
            autocomplete="off"
            class="flex-1"
          />
          <UButton
            type="submit"
            color="neutral"
            variant="outline"
            icon="i-lucide-search"
            loading-auto
            :label="t('membership.screens.list.find-button')"
          />
        </UFieldGroup>
      </UFormField>
    </UForm>
    <template v-if="matches">
      <RecordList
        v-if="matches.length"
        flush
      >
        <RecordListItem
          v-for="m in matches"
          :key="m.id"
          :name="m.name"
          :description="describe(m)"
        >
          <template #trailing>
            <IconButton
              icon="i-lucide-user-minus"
              :label="t('membership.screens.list.remove-named', { name: m.name })"
              @click="remove(m)"
            />
          </template>
        </RecordListItem>
      </RecordList>
      <p
        v-else
        class="text-sm text-muted"
      >
        {{ t('membership.screens.list.no-name-match') }}
      </p>
    </template>
  </PageSection>
</template>
