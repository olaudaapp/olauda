<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { CourseIcon } from '@/common/icons';
import { useHelpLinks } from '@/shell/composables/useHelpLinks';

defineProps<{
  show: boolean;
}>();

const emit = defineEmits<{ dismiss: [] }>();

const { t } = useI18n();
const { courseHelpUrl } = useHelpLinks();
</script>

<template>
  <BaseNotice :show="show" :icon="CourseIcon" @dismiss="emit('dismiss')">
    <span>{{ t('courses.personalized_view.notice') }}</span>
    <BaseHelpLink :to="courseHelpUrl" />
  </BaseNotice>
</template>
