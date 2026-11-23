import { useI18n } from 'vue-i18n';
import { useIsPhoneViewport } from '@/common/composables/useViewport';
import { formatDueDate } from '@/modules/tasks/utils/dueDate';
import type { NoteSummary } from '@/modules/notes/types';
import { noteDay } from '@/modules/notes/utils/shelves';

/** Lesson dates are calendar days, which stay the same in any time zone. */
const LOCAL_TIME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Names the day a note is about, like a task's day: "Mon, Nov 23". */
export function useNoteDay() {
  const { locale } = useI18n();
  const isPhoneViewport = useIsPhoneViewport();

  function formatDay(day: Date, length?: 'short' | 'long'): string {
    return formatDueDate(
      day,
      locale.value,
      length ?? (isPhoneViewport.value ? 'short' : 'long'),
      LOCAL_TIME_ZONE,
    );
  }

  const formatNoteDay = (
    note: Pick<NoteSummary, 'lessonDate' | 'createdAt'>,
    length?: 'short' | 'long',
  ) => formatDay(noteDay(note), length);

  return { formatDay, formatNoteDay };
}
