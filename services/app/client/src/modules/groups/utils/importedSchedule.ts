import type { ImportedScheduleDto } from '@/api/schema';
import type { ScheduleDraft } from '@/modules/groups/types';
import type { AbWeeks } from '@/modules/schedule/types';
import { scheduleConfigOrDefault } from '@/modules/schedule/utils/slotTimes';

/**
 * An imported schedule, to be checked before it is saved. Its lessons say
 * which days have school, on top of those the group already has, and whether
 * there are A and B weeks, but not which one this week is: `abWeeks` are those
 * known so far.
 */
export function importedDraft(
  {
    lessons,
    scheduleConfig,
  }: Pick<ImportedScheduleDto, 'lessons' | 'scheduleConfig'>,
  abWeeks: AbWeeks | null,
): Omit<ScheduleDraft, 'schoolDays'> {
  return {
    // The import precedes the save, so its lessons have no server ids yet.
    lessons: lessons.map((lesson, index) => ({
      ...lesson,
      id: `import-${index}`,
    })),
    config: scheduleConfigOrDefault(scheduleConfig),
    abWeeks: abWeeks ?? (lessons.some(({ abWeek }) => abWeek) ? [] : null),
  };
}
