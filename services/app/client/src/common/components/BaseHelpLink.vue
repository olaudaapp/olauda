<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { HelpIcon } from '@/common/icons';

/** Leads from what it stands beside to the help article about it. */
defineProps<{ to: string }>();

const { t } = useI18n();
</script>

<template>
  <BaseTooltip
    :content="t('common.actions.learn_more')"
    placement="bottom"
    class="flex shrink-0"
  >
    <a
      :href="to"
      target="_blank"
      rel="noopener noreferrer"
      class="relative rounded-full hover-brighten touch-target"
      :aria-label="t('common.actions.learn_more')"
    >
      <HelpIcon :size="16" aria-hidden="true" />
    </a>
  </BaseTooltip>
</template>
