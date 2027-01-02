<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { CourseIcon } from '@/common/icons';
import { usePersonalizedChoice } from '@/modules/courses/composables/usePersonalizedChoice';

const props = defineProps<{
  groupId: string;
}>();

const { t } = useI18n();
const { options, chosen } = usePersonalizedChoice(() => props.groupId);
</script>

<template>
  <BaseMenuSelect
    v-model="chosen"
    :options="options"
    :prefix="t('account.settings.personalization.label')"
    :icon="CourseIcon"
  />
</template>
