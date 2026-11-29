<!-- The members' area home card (R2, R3): open actions from sent rehearsal reports for the person's
     departments, each ticked done here. Absent while there are none (the count is zero). -->
<script setup lang="ts">
import type { OpenAction } from '../../shared/actions'

const { t } = useT()
const { dateTime } = useDates()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const { data, refresh } = await useAPI<{ actions: OpenAction[] }>('/api/rehearsals/me/actions', { key: 'rehearsals:my-actions' })
const busy = ref<string | null>(null)

async function done(a: OpenAction) {
  busy.value = a.noteId
  try {
    await $api(`/api/rehearsals/report-notes/${encodeURIComponent(a.noteId)}/done`, { method: 'POST', body: {} })
    toast.add({ title: t('rehearsals.actions-card.done-toast'), color: 'success' })
    await refresh()
  }
  catch (e) {
    const refusal = toRefusal(e)
    toast.add({ title: refusal.reason || t('rehearsals.actions-card.failed'), description: refusal.remedy, color: 'error' })
  }
  finally { busy.value = null }
}
</script>

<template>
  <div class="space-y-3">
    <p class="font-medium">
      {{ t('rehearsals.actions-card.title', { count: data?.actions.length ?? 0 }) }}
    </p>
    <ul class="space-y-3">
      <li
        v-for="a in data?.actions ?? []"
        :key="a.noteId"
        class="flex items-start gap-3"
      >
        <div class="min-w-0 flex-1">
          <p class="text-sm">
            {{ a.body }}
          </p>
          <p class="text-xs text-muted">
            {{ t('rehearsals.actions-card.from', { department: a.department, production: a.productionTitle, call: a.call, when: dateTime(a.startsAt) }) }}
          </p>
        </div>
        <UButton
          color="neutral"
          variant="outline"
          size="sm"
          icon="i-lucide-check"
          :label="t('rehearsals.actions-card.done')"
          :loading="busy === a.noteId"
          @click="done(a)"
        />
      </li>
    </ul>
  </div>
</template>
