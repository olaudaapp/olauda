import { describe, expect, it } from 'vitest';
import {
  ASSIGNMENT_TAGS,
  EXAM_TAGS,
  isValidTag,
  tagBelongsToType,
  tagsForType,
  typeOfTag,
} from './taskTags';

describe('taskTags', () => {
  it('includes Dalton only when enabled for assignments and all types', () => {
    expect(tagsForType('assignment', false)).not.toContain('dalton');
    expect(tagsForType('assignment', true)).toContain('dalton');
    expect(tagsForType('all', false)).not.toContain('dalton');
    expect(tagsForType('all', true)).toContain('dalton');
    expect(tagsForType('exam', true)).not.toContain('dalton');
  });

  it('maps every tag to its own task type', () => {
    for (const tag of ASSIGNMENT_TAGS) {
      expect(isValidTag(tag)).toBe(true);
      expect(typeOfTag(tag)).toBe('assignment');
      expect(tagBelongsToType(tag, 'assignment')).toBe(true);
      expect(tagBelongsToType(tag, 'exam')).toBe(false);
    }
    for (const tag of EXAM_TAGS) {
      expect(isValidTag(tag)).toBe(true);
      expect(typeOfTag(tag)).toBe('exam');
      expect(tagBelongsToType(tag, 'exam')).toBe(true);
      expect(tagBelongsToType(tag, 'assignment')).toBe(false);
    }
    expect(isValidTag('unknown')).toBe(false);
    expect(isValidTag(undefined)).toBe(false);
  });
});
