import { describe, it, expect, vi } from 'vitest';
import { ref } from 'vue';
import type { FileDraftDto, FileDraftKind } from '@/api/schema';
import { useFileDraft } from './useFileDraft';

vi.mock('./useGroups', () => ({
  useGroups: () => ({ timeZoneOf: () => 'Europe/Berlin' }),
}));

const result: FileDraftDto = {
  kind: 'assignment',
  title: 'Page 12',
  subjectId: 'math',
  courseId: 'advanced',
  type: 'homework',
};
function form(editing = false) {
  const title = ref('');
  const subject = ref('');
  const course = ref('');
  const type = ref('');
  const category = ref<FileDraftKind>('assignment');
  const group = ref('first');
  const draft = useFileDraft(
    editing,
    group,
    () => category.value,
    { title, subject, course, type },
    (data, untouched) => {
      if (untouched('type') && !type.value && data.type) type.value = data.type;
    },
  );
  return { title, subject, course, type, category, group, draft };
}

describe('files first', () => {
  it('fills title and type even with a schedule subject and keeps the existing course', () => {
    const { subject, course, title, type, draft } = form();
    subject.value = 'english';
    course.value = 'regular';
    draft.begin()?.apply(result);
    expect([subject.value, course.value, title.value, type.value]).toEqual([
      'english',
      'regular',
      'Page 12',
      'homework',
    ]);
  });

  it('preserves edits and explicit clears while the files are being read', () => {
    const { title, subject, type, draft } = form();
    const request = draft.begin();
    title.value = 'Changed';
    title.value = '';
    subject.value = 'art';
    type.value = 'project';
    request?.apply(result);
    expect([title.value, subject.value, type.value]).toEqual([
      '',
      'art',
      'project',
    ]);
  });

  it('never applies an answer to a different form or group', () => {
    const { title, category, group, draft } = form();
    const first = draft.begin();
    category.value = 'exam';
    first?.apply(result);
    category.value = 'assignment';
    const second = draft.begin();
    group.value = 'other';
    second?.apply(result);
    expect(title.value).toBe('');
  });

  it('skips edits, nonempty titles and later batches, even after removing files', () => {
    expect(form(true).draft.begin()).toBeUndefined();
    const { title, draft } = form();
    title.value = 'My title';
    expect(draft.begin()).toBeUndefined();
    title.value = ' ';
    draft.finish(0);
    expect(draft.begin()).toBeDefined();
    draft.finish(1);
    expect(draft.begin()).toBeUndefined();
  });
});
