<!-- Who runs the theatre, for a content page: ::committee. Every listed body with its listed posts in
     order, each post's own address, and its holders by name only once they agree; otherwise the
     post stands alone, never a blank. The module being off shows nothing. -->
<script setup lang="ts">
const { t } = useT()
const { day } = useDates()
const { data } = await usePublicCommittee()
const named = (holders: { name: string | null }[]) => holders.map(h => h.name).filter((n): n is string => !!n)
</script>

<template>
  <div
    v-if="data"
    class="not-prose space-y-10"
  >
    <section
      v-for="body in data.bodies"
      :key="body.id"
      :aria-labelledby="`committee-${body.id}`"
    >
      <h2
        :id="`committee-${body.id}`"
        class="text-xl font-semibold"
      >
        {{ body.name }}
      </h2>
      <p
        v-if="body.description"
        class="mt-1 text-muted"
      >
        {{ body.description }}
      </p>
      <UAlert
        v-if="body.outOfDate"
        class="mt-4"
        color="neutral"
        variant="subtle"
        icon="i-lucide-info"
        :title="t('governance.public.out-of-date')"
      />
      <RecordList
        :label="body.name"
        class="mt-4"
      >
        <RecordListItem
          v-for="post in body.posts"
          :key="post.key"
        >
          <template #name>
            <span class="font-medium">{{ post.name }}</span>
            <template v-if="named(post.holders).length">
              <span class="sr-only">: </span>
              <span class="ms-2 font-normal">{{ named(post.holders).join(', ') }}</span>
            </template>
          </template>
          <template #description>
            <span v-if="post.vacant">{{ t('governance.committee.vacant') }}</span>
            <template v-if="post.vacant && post.roleAddress">
              ·
            </template>
            <ULink
              v-if="post.roleAddress"
              :to="`mailto:${post.roleAddress}`"
              class="underline"
            >
              {{ post.roleAddress }}
            </ULink>
          </template>
          <template
            v-if="post.holders.some(h => h.bio)"
            #below
          >
            <p
              v-for="(h, i) in post.holders.filter(x => x.bio)"
              :key="i"
              class="whitespace-pre-line text-sm"
            >
              {{ h.bio }}
            </p>
          </template>
        </RecordListItem>
      </RecordList>
    </section>
    <p
      v-if="!data.bodies.length"
      class="text-muted"
    >
      {{ t('governance.public.empty') }}
    </p>
    <p
      v-if="data.lastChanged"
      class="text-sm text-muted"
    >
      {{ t('governance.public.last-changed', { date: day(data.lastChanged) }) }}
    </p>
  </div>
</template>
