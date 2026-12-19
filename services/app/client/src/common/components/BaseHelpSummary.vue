<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { HelpSection } from '@/common/types';

defineProps<{
  title: string;
  description: string;
  sections: HelpSection[];
}>();

const { t } = useI18n();

const isModalOpen = ref(false);
</script>

<template>
  <p class="text-on-ghost-muted">
    {{ description }}
    <BaseLink inline @click="isModalOpen = true">
      {{ t('common.actions.learn_more') }}
    </BaseLink>
  </p>

  <BaseHelpModal
    :open="isModalOpen"
    :title="title"
    :description="description"
    :sections="sections"
    @close="isModalOpen = false"
  >
    <!-- Passed on only when given, as help with content of its own keeps
         the web's sheet in the iOS app. -->
    <template v-if="$slots.default" #default><slot></slot></template>
  </BaseHelpModal>
</template>
