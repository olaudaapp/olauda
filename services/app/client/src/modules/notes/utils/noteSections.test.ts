import { describe, expect, it } from 'vitest';
import type { NoteSummary } from '@/modules/notes/types';
import { groupNotesBySection, noteSchoolDay } from './noteSections';

function note(overrides: Partial<NoteSummary>): NoteSummary {
  return {
    id: crypto.randomUUID(),
    title: 'Note',
    subjectName: 'math',
    takesCourse: true,
    excerpt: '',
    attachmentCount: 0,
    createdAt: '2026-10-11T21:30:00Z',
    updatedAt: '2026-10-11T21:30:00Z',
    ...overrides,
  };
}

describe('noteSchoolDay', () => {
  it('uses the lesson date as-is when present', () => {
    expect(
      noteSchoolDay(
        { lessonDate: '2026-10-05', createdAt: '2026-10-11T22:30:00Z' },
        'Europe/Berlin',
      ),
    ).toBe('2026-10-05');
  });

  it('falls back to the creation day in the group’s time zone', () => {
    // 2026-10-11T22:30:00Z is Monday 12 October 00:30 in Berlin, Sunday in New York.
    expect(
      noteSchoolDay(
        { lessonDate: null, createdAt: '2026-10-11T22:30:00Z' },
        'Europe/Berlin',
      ),
    ).toBe('2026-10-12');
    expect(
      noteSchoolDay(
        { lessonDate: null, createdAt: '2026-10-11T22:30:00Z' },
        'America/New_York',
      ),
    ).toBe('2026-10-11');
  });
});

describe('groupNotesBySection', () => {
  it('groups consecutive notes in the same section in order', () => {
    const a = note({ id: 'a', lessonDate: '2026-10-11' });
    const b = note({ id: 'b', lessonDate: '2026-10-11' });
    const c = note({ id: 'c', lessonDate: '2026-10-10' });

    const sections = groupNotesBySection([a, b, c], (item) =>
      item.lessonDate === '2026-10-11'
        ? { key: 'today', label: 'Today' }
        : { key: 'yesterday', label: 'Yesterday' },
    );

    expect(sections).toEqual([
      { key: 'today', label: 'Today', notes: [a, b] },
      { key: 'yesterday', label: 'Yesterday', notes: [c] },
    ]);
  });

  it('gives recurring non-contiguous sections unique keys', () => {
    const a = note({ id: 'a' });
    const b = note({ id: 'b' });
    const c = note({ id: 'c' });

    const sections = groupNotesBySection([a, b, c], (item) =>
      item.id === 'b'
        ? { key: 'other', label: 'Other' }
        : { key: 'same', label: 'Same' },
    );

    expect(sections.map(({ key }) => key)).toEqual(['same', 'other', 'same:1']);
  });
});
