<!-- A production page's effects and content warnings: those the reader asked to be told about
     first, the rest one press away with a bell to ask, and a line when there are none. -->
<script setup lang="ts">
const props = defineProps<{ production: ShowPage }>()
const { t } = useT()
const { word } = usePublicWords(() => props.production.wording)
const tell = useTellMeAbout()
const asked = computed(() => props.production.advisories.filter(a => tell.has(a.termId)))
</script>

<template>
  <section
    v-if="production.effects.length"
    aria-labelledby="effects-heading"
    class="space-y-2"
  >
    <h2
      id="effects-heading"
      class="text-lg font-semibold text-highlighted"
    >
      {{ t('public-site.production.effects') }}
    </h2>
    <ul class="space-y-1">
      <li
        v-for="e in production.effects"
        :key="e.termId"
        class="flex items-start gap-2"
      >
        <UIcon
          :name="e.icon ?? 'i-lucide-triangle-alert'"
          class="mt-1 size-4 shrink-0 text-muted"
        />
        <span><span class="font-medium">{{ e.label }}</span><span v-if="e.detail">: {{ e.detail }}</span></span>
      </li>
    </ul>
  </section>

  <section
    v-if="asked.length"
    class="space-y-1 rounded-lg border border-default bg-elevated/50 px-4 py-3"
    aria-labelledby="asked-heading"
  >
    <h2
      id="asked-heading"
      class="text-sm font-semibold text-highlighted"
    >
      {{ t('public-site.production.asked-heading') }}
    </h2>
    <ul class="space-y-1">
      <li
        v-for="a in asked"
        :key="a.termId"
      >
        <span class="font-medium">{{ a.label }}</span><span v-if="a.level"> · {{ t(`public-site.production.level-${a.level}`) }}</span><span v-if="a.detail">: {{ a.detail }}</span>
      </li>
    </ul>
  </section>

  <UCollapsible
    v-if="production.advisories.length || production.contentNote"
    class="group rounded-lg border border-default"
  >
    <UButton
      color="neutral"
      variant="ghost"
      block
      class="justify-between px-4 py-3"
      trailing-icon="i-lucide-chevron-down"
      :ui="{ trailingIcon: 'transition-transform duration-200 group-data-[state=open]:rotate-180' }"
      :label="t('public-site.production.advisories', { count: production.advisories.length })"
    />
    <template #content>
      <div class="space-y-2 px-4 pb-4">
        <ul class="space-y-2">
          <li
            v-for="a in production.advisories"
            :key="a.termId"
            class="flex items-start justify-between gap-2"
          >
            <UCollapsible
              v-if="a.detail"
              class="group/warning min-w-0 flex-1"
            >
              <UButton
                color="neutral"
                variant="link"
                class="p-0 text-start text-default"
                trailing-icon="i-lucide-chevron-down"
                :ui="{ trailingIcon: 'transition-transform duration-200 group-data-[state=open]/warning:rotate-180' }"
                :aria-label="t('public-site.production.warning-detail', { label: a.label })"
              >
                <span><span class="font-medium">{{ a.label }}</span><span v-if="a.level"> · {{ t(`public-site.production.level-${a.level}`) }}</span></span>
              </UButton>
              <template #content>
                <p class="mt-1 text-sm text-muted">
                  {{ a.detail }}
                </p>
              </template>
            </UCollapsible>
            <span
              v-else
              class="min-w-0 flex-1"
            ><span class="font-medium">{{ a.label }}</span><span v-if="a.level"> · {{ t(`public-site.production.level-${a.level}`) }}</span></span>
            <IconButton
              :icon="tell.has(a.termId) ? 'i-lucide-bell-ring' : 'i-lucide-bell'"
              :label="t(tell.has(a.termId) ? 'public-site.production.tell-remove' : 'public-site.production.tell-add', { label: a.label })"
              :aria-pressed="tell.has(a.termId)"
              :variant="tell.has(a.termId) ? 'soft' : 'ghost'"
              size="xs"
              @click="tell.toggle(a.termId)"
            />
          </li>
        </ul>
        <p class="text-xs text-muted">
          {{ t('public-site.production.tell-note') }}
          <UButton
            v-if="tell.ids.value.length"
            :label="t('public-site.production.tell-clear')"
            color="neutral"
            variant="link"
            size="xs"
            @click="tell.clear()"
          />
        </p>
        <MarkdownText
          v-if="production.contentNote"
          :text="production.contentNote"
          class="text-sm text-muted"
        />
      </div>
    </template>
  </UCollapsible>
  <p
    v-if="!production.effects.length && production.effectsConfirmedNone && !production.advisories.length && production.advisoriesConfirmedNone"
    class="text-sm text-muted"
  >
    {{ t('public-site.production.no-advisories', { production: word('production') }) }}
  </p>
  <template v-else>
    <p
      v-if="!production.effects.length && production.effectsConfirmedNone"
      class="text-sm text-muted"
    >
      {{ t('public-site.production.no-effects', { production: word('production') }) }}
    </p>
    <p
      v-if="!production.advisories.length && production.advisoriesConfirmedNone"
      class="text-sm text-muted"
    >
      {{ t('public-site.production.no-warnings', { production: word('production') }) }}
    </p>
  </template>
</template>
