<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { ListFilter } from '@lucide/vue';
import type { HelpSection } from '@/common/types';

withDefaults(
  defineProps<{
    show: boolean;
    /** Off for a page shown again, which should not replay its entrance. */
    entrance?: boolean;
  }>(),
  { entrance: true },
);

const emit = defineEmits<{ dismiss: [] }>();

const i18n = useI18n();
const t = i18n.t.bind(i18n);
const tm = i18n.tm.bind(i18n);
</script>

<template>
  <BaseNotice
    :show="show"
    :icon="ListFilter"
    :entrance="entrance"
    @dismiss="emit('dismiss')"
  >
    <span>{{ t('courses.personalized_view.notice') }}</span>
    <BaseInfoButton
      :title="t('courses.personalized_view.help.title')"
      :description="t('courses.personalized_view.help.description')"
      :sections="tm('courses.personalized_view.help.sections') as HelpSection[]"
      :icon-size="16"
    />
  </BaseNotice>
</template>
