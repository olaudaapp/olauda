import { watch, type Ref, type WatchHandle } from 'vue';
import type { FileDraftDto, FileDraftKind } from '@/api/schema';
import { schoolDayOf } from '@/modules/tasks/utils/dueDate';
import { useGroups } from './useGroups';

interface DraftFields {
  title: Ref<string>;
  subject: Ref<string>;
  course: Ref<string>;
}

export function useFileDraft<T extends DraftFields>(
  editing: boolean,
  groupId: Ref<string>,
  kind: () => FileDraftKind,
  fields: T,
  applyDetails: (
    draft: FileDraftDto,
    untouched: (key: keyof T) => boolean,
  ) => void,
) {
  const { timeZoneOf } = useGroups();
  let firstBatch = !editing;
  const changed = new Set<keyof T>();
  const tracking: WatchHandle[] = [];

  function begin() {
    if (!firstBatch || fields.title.value.trim()) return;
    const id = groupId.value;
    const requested = kind();
    changed.clear();
    // Synchronous tracking also catches a field edited and cleared while waiting.
    for (const key in fields) {
      tracking.push(
        watch(fields[key] as Ref<unknown>, () => changed.add(key), {
          flush: 'sync',
        }),
      );
    }
    return {
      kind: requested,
      today: schoolDayOf(new Date(), timeZoneOf(id)),
      apply(draft: FileDraftDto) {
        if (
          groupId.value !== id ||
          kind() !== requested ||
          draft.kind !== requested
        )
          return;
        const untouched = (key: keyof T) => !changed.has(key);
        if (untouched('title') && !fields.title.value.trim())
          fields.title.value = draft.title;
        if (untouched('subject') && !fields.subject.value && draft.subjectId) {
          fields.subject.value = draft.subjectId;
        }
        if (
          draft.courseId &&
          draft.subjectId === fields.subject.value &&
          untouched('course') &&
          !fields.course.value
        ) {
          fields.course.value = draft.courseId;
        }
        applyDetails(draft, untouched);
      },
    };
  }

  function finish(added: number) {
    for (const stop of tracking) stop();
    tracking.length = 0;
    if (added) firstBatch = false;
  }

  return { begin, finish };
}

export type FileDraft = ReturnType<typeof useFileDraft>;
