<!-- PD-08: the team's contact sheet in the workspace, with my own switch. Off by default for each
     person; the email and phone come from their account as the sheet is drawn. -->
<script setup lang="ts">
import type { ContactSheet } from '../../shared/productions'

const props = defineProps<{ productionId: string }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const { data, refresh } = await useAPI<ContactSheet>(() => `/api/productions/${props.productionId}/team/contacts`, { key: `productions:contacts:${props.productionId}` })
const saving = ref(false)

async function share(on: boolean) {
  saving.value = true
  try {
    await $api(`/api/productions/${props.productionId}/team/sharing`, { method: 'PUT', body: { share: on } })
    toast.add({ title: t(on ? 'productions.contacts.shared' : 'productions.contacts.unshared'), color: 'success' })
    await refresh()
  }
  catch (e) {
    const r = toRefusal(e)
    toast.add({ title: r.reason, description: r.remedy, color: 'error' })
  }
  finally { saving.value = false }
}
</script>

<template>
  <PageSection
    v-if="data?.enabled"
    :title="t('productions.contacts.title')"
    :description="t('productions.contacts.help')"
  >
    <USwitch
      v-if="data.onTeam"
      :model-value="data.sharing"
      :loading="saving"
      :label="t('productions.contacts.share')"
      :description="t('productions.contacts.share-help')"
      class="mb-4"
      @update:model-value="share"
    />
    <p
      v-if="!data.contacts.length"
      class="text-sm text-muted"
    >
      {{ t('productions.contacts.empty') }}
    </p>
    <RecordList
      v-else
      :label="t('productions.contacts.title')"
      flush
    >
      <RecordListItem
        v-for="c in data.contacts"
        :key="c.accountId"
        :name="c.name"
        :description="c.positions.join(', ')"
      >
        <UBadge
          v-if="data.underEighteen.includes(c.accountId)"
          :label="t('productions.team.under-18')"
          color="warning"
          variant="subtle"
        />
        <div class="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <ULink
            v-if="c.email"
            :to="`mailto:${c.email}`"
          >
            {{ c.email }}
          </ULink>
          <ULink
            v-if="c.phone"
            :to="`tel:${c.phone}`"
          >
            {{ c.phone }}
          </ULink>
        </div>
      </RecordListItem>
    </RecordList>
  </PageSection>
</template>
