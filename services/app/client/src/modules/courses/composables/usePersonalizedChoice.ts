import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useI18n } from 'vue-i18n';
import { AllCoursesIcon, CourseIcon } from '@/common/icons';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { usePersonalization } from './usePersonalization';

/** Whether a group's views show the member's own or all courses, as a choice. */
export function usePersonalizedChoice(
  groupId: MaybeRefOrGetter<string | null>,
) {
  const { t } = useI18n();
  const { findGroup } = useGroups();
  const { setPersonalization } = usePersonalization();

  const options = computed(() => [
    {
      value: 'mine',
      label: t('account.settings.personalization.options.mine'),
      icon: CourseIcon,
    },
    {
      value: 'all',
      label: t('account.settings.personalization.options.all'),
      icon: AllCoursesIcon,
    },
  ]);

  const chosen = computed<string>({
    get: () =>
      (findGroup(toValue(groupId))?.personalized ?? true) ? 'mine' : 'all',
    set: (value: string) => {
      const id = toValue(groupId);
      if (id && value !== chosen.value) {
        void setPersonalization(id, value === 'mine');
      }
    },
  });

  return { options, chosen };
}
