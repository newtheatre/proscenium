<!-- A form as the person answering it sees it (FB-302, FB-303), at the address it was shared at. A form
     that cannot be loaded says why: Try again where that can help, the way back where it cannot. -->
<script setup lang="ts">
import type { FormsOpen } from '../../components/FormsAnswering.vue'

definePageMeta({ key: 'forms-answer' })
const { t } = useT()
const route = useRoute()
const slug = computed(() => String(route.params.slug))

// A form attached to another module's record is answered at the same address, with the place named.
const place = computed(() => typeof route.query.place === 'string' ? route.query.place : '')
const at = computed(() => place.value ? `?place=${encodeURIComponent(place.value)}` : '')

const { data, status, error, refresh } = await useAPI<FormsOpen & { movedTo?: string }>(() => `/api/forms/open/${encodeURIComponent(slug.value)}${at.value}`, { key: `forms:open:${slug.value}:${place.value}` })
// An address the form used to have: on to where it is now, with whatever else the link carried.
const movedTo = data.value?.movedTo
if (movedTo) await navigateTo(`/forms/${encodeURIComponent(movedTo)}${at.value}`, { redirectCode: 301, external: true }) // not-policy: HTTP status
</script>

<template>
  <PageFrame
    :title="data?.title ?? t('forms.screens.answer.title')"
    :description="data?.about?.name ? `${t(data.about.label)}: ${data.about.name}` : undefined"
    width="reading"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: form }">
        <FormsAnswering
          :form="form"
          :slug="slug"
          :place="place"
          :refresh="refresh"
        />
      </template>
    </DataBoundary>
  </PageFrame>
</template>
