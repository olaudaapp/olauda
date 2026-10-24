<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { HelpSection } from '@/common/types';

const i18n = useI18n();
const t = i18n.t.bind(i18n);
const tm = i18n.tm.bind(i18n);
</script>

<template>
  <div class="flex flex-col gap-8">
    <BaseHelpSummary
      :title="t('todos.help.title')"
      :description="t('todos.help.description')"
      :sections="tm('todos.help.sections') as HelpSection[]"
    />
  </div>
</template>
