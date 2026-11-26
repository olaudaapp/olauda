import { describe, expect, it } from 'vitest';
import {
  ASSIGNMENT_TYPES,
  EXAM_TYPES,
  categoryOfType,
  isValidTaskType,
  typeBelongsToCategory,
  typesForCategory,
} from './taskTypes';

describe('taskTypes', () => {
  it('includes Dalton only when enabled for assignments and all categories', () => {
    expect(typesForCategory('assignment', false)).not.toContain('dalton');
    expect(typesForCategory('assignment', true)).toContain('dalton');
    expect(typesForCategory('all', false)).not.toContain('dalton');
    expect(typesForCategory('all', true)).toContain('dalton');
    expect(typesForCategory('exam', true)).not.toContain('dalton');
  });

  it('maps every type to its own category', () => {
    for (const type of ASSIGNMENT_TYPES) {
      expect(isValidTaskType(type)).toBe(true);
      expect(categoryOfType(type)).toBe('assignment');
      expect(typeBelongsToCategory(type, 'assignment')).toBe(true);
      expect(typeBelongsToCategory(type, 'exam')).toBe(false);
    }
    for (const type of EXAM_TYPES) {
      expect(isValidTaskType(type)).toBe(true);
      expect(categoryOfType(type)).toBe('exam');
      expect(typeBelongsToCategory(type, 'exam')).toBe(true);
      expect(typeBelongsToCategory(type, 'assignment')).toBe(false);
    }
    expect(isValidTaskType('unknown')).toBe(false);
    expect(isValidTaskType(undefined)).toBe(false);
  });
});
