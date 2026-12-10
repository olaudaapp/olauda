import { computed, toValue, type MaybeRefOrGetter, type Ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useNow } from '@vueuse/core';
import { useGroups } from '@/modules/groups/composables/useGroups';
import {
  dueSectionKey,
  dueSectionOfDay,
  firstDayOfWeek,
  formatSectionMonth,
} from '@/modules/tasks/utils/dueSection';
import type { NoteSummary } from '@/modules/notes/types';
import {
  groupNotesBySection,
  noteSchoolDay,
} from '@/modules/notes/utils/noteSections';

/** Often enough for the sections to move on shortly after midnight. */
const NOW_INTERVAL_MS = 60_000;

/** Groups the notes into the same date sections as the task list. */
export function useNoteSections(
  groupId: MaybeRefOrGetter<string>,
  notes: Readonly<Ref<readonly NoteSummary[]>>,
) {
  const { t, locale } = useI18n();
  const { timeZoneOf } = useGroups();
  const now = useNow({ interval: NOW_INTERVAL_MS });
  const weekStart = computed(() => firstDayOfWeek(locale.value));

  const sections = computed(() => {
    const timeZone = timeZoneOf(toValue(groupId));
    const currentNow = now.value;
    const currentWeekStart = weekStart.value;
    const currentLocale = locale.value;

    return groupNotesBySection(notes.value, (note) => {
      const section = dueSectionOfDay(
        noteSchoolDay(note, timeZone),
        currentNow,
        currentWeekStart,
        timeZone,
      );
      return {
        key: dueSectionKey(section),
        label:
          section.kind === 'month'
            ? formatSectionMonth(section, currentLocale, currentNow, timeZone)
            : t(`tasks.sections.${section.kind}`),
      };
    });
  });

  return { sections };
}
