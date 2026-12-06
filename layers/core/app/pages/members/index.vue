<!-- The members' area home, a PageHome (UI-16): the cards modules put on it (core.home-card with home
     'members'), such as the holder's membership card and their next shift. The bar is the way to each
     section, so the home repeats none of them; with no card to show it says so. -->
<script setup lang="ts">
const { t } = useT()
const { viewer } = useViewer()
const { data: navigation } = await useNavigation('members')
const title = computed(() => viewer.value.membersName ?? t('core.menu.members'))
const sections = computed(() => !!navigation.value?.items.length)
</script>

<template>
  <PageHome
    :title="title"
    home="members"
    :empty-title="sections ? 'core.members.all-clear' : 'core.members.nothing'"
    :empty-description="sections ? 'core.members.all-clear-description' : 'core.members.nothing-description'"
  />
</template>
