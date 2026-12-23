import type { ImportedScheduleDto } from '@/api/schema';
import type { ScheduleDraft } from '@/modules/groups/types';
import { scheduleConfigOrDefault } from '@/modules/schedule/utils/slotTimes';

/** An imported schedule, to be checked before it is saved. */
export function importedDraft({
  lessons,
  scheduleConfig,
}: Pick<ImportedScheduleDto, 'lessons' | 'scheduleConfig'>): ScheduleDraft {
  return {
    // The import precedes the save, so its lessons have no server ids yet.
    lessons: lessons.map((lesson, index) => ({
      ...lesson,
      id: `import-${index}`,
    })),
    config: scheduleConfigOrDefault(scheduleConfig),
  };
}
