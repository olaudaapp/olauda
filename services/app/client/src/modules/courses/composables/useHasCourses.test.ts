import { afterEach, describe, expect, it, vi } from 'vitest';
import { effectScope, type EffectScope } from 'vue';
import { queryClient } from '@/api/queryClient';
import type { Subject } from '@/modules/courses/types';
import { courseKeys } from '@/modules/courses/utils/courseQueries';
import { useHasCourses } from './useHasCourses';

const user = vi.hoisted(() => ({ takenCourseIds: new Set<string>() }));

vi.mock('@/api/client', () => ({ default: {}, unwrap: vi.fn() }));
vi.mock('@/modules/account/stores/useUserStore', () => ({
  useUserStore: () => user,
}));

const subject = (id: string, ...courseIds: string[]): Subject => ({
  id,
  name: id,
  category: courseIds.length > 0 ? 'elective' : 'core',
  isDalton: false,
  courses: courseIds.map((courseId) => ({ id: courseId, name: courseId })),
});

queryClient.setQueryData(courseKeys.subjects('class'), [
  subject('math'),
  subject('french', 'french-a', 'french-b'),
]);
queryClient.setQueryData(courseKeys.subjects('study-group'), [subject('bio')]);

let scope: EffectScope;

function hasCourses(groupId: string | null, ...taken: string[]) {
  user.takenCourseIds = new Set(taken);
  scope = effectScope();
  return scope.run(() => useHasCourses(groupId))!.value;
}

describe('useHasCourses', () => {
  afterEach(() => scope.stop());

  it('tells who takes a course of the group', () => {
    expect(hasCourses('class', 'french-b')).toBe(true);
  });

  it('is false for a member who skipped picking courses', () => {
    expect(hasCourses('class')).toBe(false);
  });

  it('leaves out courses of other groups and deleted ones', () => {
    expect(hasCourses('study-group', 'french-b')).toBe(false);
    expect(hasCourses('class', 'french-c')).toBe(false);
  });

  it('is false outside a group', () => {
    expect(hasCourses(null, 'french-b')).toBe(false);
  });
});
