import type { ImportedScheduleDto } from '@/api/schema';
import type { ScheduleDraft } from '@/modules/groups/types';
import { scheduleConfigOrDefault } from '@/modules/schedule/utils/slotTimes';

/**
 * An imported schedule, to be checked before it is saved. Its lessons say
 * which days have school, on top of those the group already has.
 */
export function importedDraft({
  lessons,
  scheduleConfig,
}: Pick<ImportedScheduleDto, 'lessons' | 'scheduleConfig'>): Omit<
  ScheduleDraft,
  'schoolDays'
> {
  return {
    // The import precedes the save, so its lessons have no server ids yet.
    lessons: lessons.map((lesson, index) => ({
      ...lesson,
      id: `import-${index}`,
    })),
    config: scheduleConfigOrDefault(scheduleConfig),
  };
}
