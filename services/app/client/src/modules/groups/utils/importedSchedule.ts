import type { ImportedScheduleDto } from '@/api/schema';
import {
  lessonLastSlot,
  lessonSubjectName,
} from '@/modules/schedule/utils/lesson';
import { scheduleConfigOrDefault } from '@/modules/schedule/utils/slotTimes';

export function importedTimetable({
  lessons,
  createdSubjects,
  scheduleConfig,
}: Pick<
  ImportedScheduleDto,
  'lessons' | 'createdSubjects' | 'scheduleConfig'
>) {
  // Retrying an import can reuse subjects created on the first attempt.
  const subjects = new Set(createdSubjects);
  for (const lesson of lessons) {
    const name = lessonSubjectName(lesson);
    if (name) subjects.add(name);
  }

  return {
    subjects: [...subjects],
    // The import precedes the save, so it has no server lesson IDs.
    lessons: lessons.map((lesson, index) => ({
      ...lesson,
      id: `import-${index}`,
    })),
    firstDay: lessons.length
      ? Math.min(...lessons.map(({ day }) => day))
      : undefined,
    config: {
      ...scheduleConfigOrDefault(scheduleConfig),
      totalSlots: Math.max(0, ...lessons.map(lessonLastSlot)),
    },
  };
}
