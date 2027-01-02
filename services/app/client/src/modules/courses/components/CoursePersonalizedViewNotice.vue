<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { CourseIcon } from '@/common/icons';
import { useHasCourses } from '@/modules/courses/composables/useHasCourses';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import type { HelpSection } from '@/common/types';

defineProps<{
  show: boolean;
}>();

const emit = defineEmits<{ dismiss: [] }>();

const i18n = useI18n();
const t = i18n.t.bind(i18n);
const tm = i18n.tm.bind(i18n);
const hasCourses = useHasCourses(useGroupPageId());

const sections = computed(() => {
  const all: HelpSection[] = tm('courses.personalized_view.help.sections');
  // The last one leads to the choice in the group menu, which takes a course.
  return hasCourses.value ? all : all.slice(0, -1);
});
</script>

<template>
  <BaseNotice :show="show" :icon="CourseIcon" @dismiss="emit('dismiss')">
    <span>{{ t('courses.personalized_view.notice') }}</span>
    <BaseInfoButton
      :title="t('courses.personalized_view.help.title')"
      :description="t('courses.personalized_view.help.description')"
      :sections="sections"
      :icon-size="16"
    />
  </BaseNotice>
</template>
