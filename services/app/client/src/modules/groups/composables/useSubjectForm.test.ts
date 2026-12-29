import { describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import type { AdminSubject, GroupType } from '@/modules/groups/types';
import { useSubjectForm } from './useSubjectForm';

vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key: string) => key,
    tm: () => ({}),
    locale: ref('de'),
  }),
}));
vi.mock('./useGroups', () => ({
  useGroups: () => ({ activeGroupType: ref<GroupType>('regular') }),
}));

const subject = (changes: Partial<AdminSubject> = {}): AdminSubject => ({
  id: 'maths',
  name: 'Robotics',
  category: 'core',
  isDalton: false,
  courses: [],
  ...changes,
});

function formOf(loaded: AdminSubject) {
  const form = useSubjectForm();
  form.refresh(loaded);
  return form;
}

describe('refreshing the subject form', () => {
  it('keeps what was typed when only the courses changed', () => {
    const form = formOf(subject());
    form.namePicker.customName.value = 'Robots';
    form.setCategory('extra');
    form.isDalton.value = true;

    form.refresh(subject({ courses: [{ id: 'a', name: 'A' }] }));

    expect(form.namePicker.storedName.value).toBe('Robots');
    expect(form.category.value).toBe('extra');
    expect(form.isDalton.value).toBe(true);
  });

  it('takes over what was saved elsewhere, except where it was edited', () => {
    const form = formOf(subject());
    form.setCategory('extra');

    form.refresh(
      subject({ name: 'Informatics', category: 'elective', isDalton: true }),
    );

    expect(form.namePicker.storedName.value).toBe('Informatics');
    expect(form.category.value).toBe('extra');
    expect(form.isDalton.value).toBe(true);
  });

  it('replaces everything with another subject', () => {
    const form = formOf(subject());
    form.namePicker.customName.value = 'Robots';

    form.refresh(subject({ id: 'art', name: 'Pottery', category: 'extra' }));

    expect(form.namePicker.storedName.value).toBe('Pottery');
    expect(form.category.value).toBe('extra');
  });
});
