<!-- Forms (FB-201, FB-208; part 17): the forms this person may build, filed by area. Stand-alone forms
     (in no place) open first; a tab for each area whose slots hold forms lists those, each saying what
     it is for with a link to that page; All is the whole register. A search looks through every area. -->
<script setup lang="ts">
import type { FormsListed } from '../../../components/FormsListRow.vue'

const { t } = useT()
const { data, status, error, refresh } = await useAPI<{ forms: FormsListed[] }>('/api/forms/forms', { key: 'forms:forms' })
const forms = computed(() => data.value?.forms)
const { tabs, view, nameOfView, listName, search, searching, clearSearch, words, grouped, groups, archived, current } = useFormsList(forms)
const creating = ref(false)
const start = () => { creating.value = true }
</script>

<template>
  <PageFrame
    :title="t('forms.navigation.forms.label')"
    :description="t('forms.screens.list.help')"
  >
    <template #primary>
      <SearchToggle
        v-if="(data?.forms.length ?? 0) > 5"
        v-model="search"
        v-model:open="searching"
        :label="t('forms.screens.list.search')"
      />
      <UButton
        :label="t('forms.screens.list.new')"
        icon="i-lucide-plus"
        :ui="{ label: searching ? 'max-sm:sr-only' : '' }"
        @click="start"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!data?.forms.length"
        icon="i-lucide-file-text"
        :title="t('forms.screens.list.empty')"
        :description="t('forms.screens.list.empty-help')"
        :action="{ label: t('forms.screens.list.new'), icon: 'i-lucide-plus', onClick: start }"
      />
      <div
        v-else
        class="space-y-4"
      >
        <TabStrip v-if="tabs.length && !words">
          <UTabs
            v-model="view"
            :items="tabs"
            :content="false"
            variant="link"
            :aria-label="t('forms.screens.list.areas')"
            :ui="{ list: 'overflow-x-auto overflow-y-hidden [scrollbar-width:none]', trigger: 'shrink-0', label: 'whitespace-nowrap overflow-visible' }"
          />
        </TabStrip>
        <p
          v-if="words && current.length"
          class="text-sm text-muted"
        >
          {{ t('forms.screens.list.found', { count: current.length }) }}
        </p>
        <NoMatches
          v-if="words && !current.length && !archived.length"
          :title="t('forms.screens.list.none-match', { words })"
          @clear="clearSearch"
        />
        <EmptyState
          v-else-if="!current.length && !words"
          icon="i-lucide-archive"
          :title="t('forms.screens.list.all-archived')"
        />
        <div
          v-for="g in groups"
          :key="g.id"
          class="space-y-2"
        >
          <h2
            v-if="grouped"
            :id="`forms-area-${g.id}`"
            class="text-sm font-semibold text-highlighted"
          >
            {{ nameOfView(g.id) }}
          </h2>
          <RecordList
            :label="grouped ? undefined : listName(g.id)"
            :labelled-by="grouped ? `forms-area-${g.id}` : undefined"
          >
            <FormsListRow
              v-for="f in g.forms"
              :key="f.id"
              :form="f"
              :area="g.id"
            />
          </RecordList>
        </div>
        <CollapsibleDivider
          :label="t('forms.screens.list.archived')"
          :count="archived.length"
        >
          <RecordList :label="t('forms.screens.list.archived')">
            <FormsListRow
              v-for="f in archived"
              :key="f.id"
              :form="f"
              :area="grouped ? '' : view"
              muted
            />
          </RecordList>
        </CollapsibleDivider>
      </div>
    </DataBoundary>
    <FormsNewFormDialog v-model:open="creating" />
  </PageFrame>
</template>
