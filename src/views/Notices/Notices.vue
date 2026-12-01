<template>
  <BContainer fluid="xl">
    <page-title :title="$t('appPageTitle.notices')" />
    <notices-text class="notice"></notices-text>
  </BContainer>
</template>

<script setup>
import { onMounted } from 'vue';
import useLoadingBar from '@/components/Composables/useLoadingBarComposable';
import NoticesText from '@/views/Notices/NoticesText.vue';
import PageTitle from '@/components/Global/PageTitle.vue';
import { useContextMenu } from '@/components/ContextMenu';

const { hideLoader } = useLoadingBar();

// Context menu: no full page screenshot or save page as on this page
useContextMenu({ hide: ['screenshot', 'savePageAs'] });

onMounted(() => {
  hideLoader();
});
</script>

<style scoped>
.notice {
  overflow-x: hidden;
  white-space: break-spaces;
}
</style>
