/* The start data keeps to what the servers accept, whatever day it is. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isoDay, occurrences } from '../../seed/calendar.mjs';
import { buildSeed } from '../../seed/index.mjs';
import * as timetables from '../../seed/timetables.mjs';

process.env.TZ = 'Europe/Berlin';

const store = { put() {} };
const secrets = { authEncryptionKey: 'a', authKeyPepper: 'b' };
const HOUR_MS = 3_600_000;

const LIMITS = [
  ['items', 'title', 60],
  ['items', 'description', 1000],
  ['items', 'custom_subject', 100],
  ['notes', 'title', 80],
  ['notes', 'topic', 40],
  ['notes', 'content', 10_000],
  ['announcements', 'content', 500],
  ['groups', 'name', 100],
  ['subjects', 'name', 60],
  ['courses', 'name', 60],
  ['users', 'name', 50],
  ['days_off', 'name', 60],
];

describe('start data', () => {
  // A school day, a weekend, New Year and both clock changes.
  for (const day of [
    '2026-11-17T09:50',
    '2026-12-26T21:00',
    '2027-01-01T00:10',
    '2027-03-28T12:00',
    '2026-10-25T02:30',
  ]) {
    const now = new Date(day);
    const { app } = buildSeed({ store, secrets, now });

    it(`fits the limits on ${day}`, () => {
      for (const [table, column, max] of LIMITS) {
        for (const row of app.get(table)) {
          const length = [...(row[column] ?? '')].length;
          assert.ok(length <= max, `${table}.${column}: ${row[column]}`);
        }
      }
    });

    it(`has tasks ahead, due at midnight, on ${day}`, () => {
      const ahead = app.get('items').filter(({ due_date: due }) => due > now);
      assert.ok(ahead.length > 40);
      for (const { due_date: due } of app.get('items')) {
        assert.equal(due.getHours(), 0);
      }
    });

    it(`writes nothing from the future on ${day}`, () => {
      const written = [
        'items',
        'notes',
        'announcements',
        'user_activity',
        'user_roles',
      ].flatMap((table) =>
        app.get(table).map((row) => row.created_at ?? row.assigned_at),
      );
      const latest = new Date(Math.max(...written.filter(Boolean)));
      assert.ok(latest <= now, `${latest}`);
    });

    it(`starts every week on a Monday on ${day}`, () => {
      for (const { week_start: week } of app.get('schedule_subs')) {
        assert.equal(new Date(`${week}T12:00`).getDay(), 1);
      }
    });
  }

  it('is the same on every reset', () => {
    const ids = () =>
      buildSeed({ store, secrets, now: new Date() })
        .app.get('items')
        .map(({ id }) => id);
    assert.deepEqual(ids(), ids());
  });
});

it('finds a lesson only in its A or B week', () => {
  const days = (now, options) =>
    occurrences([{ day: 1, slot: 1, abWeek: 'B' }], new Date(now), 2, {
      abWeeks: [{ from: '2026-10-19', week: 'A' }],
      ...options,
    }).map(({ date }) => isoDay(date));

  // Across the end of summer time.
  assert.deepEqual(days('2026-10-20T12:00'), ['2026-10-26', '2026-11-09']);
  assert.deepEqual(days('2026-10-20T12:00', { past: true }), [
    '2026-10-12',
    '2026-09-28',
  ]);
});

describe('timetables', () => {
  for (const [name, { lessons, config, subjects }] of Object.entries(
    timetables,
  )) {
    it(`${name} has no clashes and no unknown subject`, () => {
      const known = new Set(subjects.map((subject) => subject.name));
      const taken = new Map();
      for (const lesson of lessons) {
        const { day, slot, duration, subject, course, dalton, abWeek } = lesson;
        assert.ok(dalton || known.has(subject), subject);
        for (let at = slot; at < slot + duration; at++) {
          assert.ok(
            at <= config.totalSlots,
            `${subject} on ${day} ends too late`,
          );
          // Courses run side by side, a whole class only once a week.
          for (const week of abWeek ? [abWeek] : ['A', 'B']) {
            const other = taken.get(`${day}/${at}/${week}`);
            assert.ok(
              !other || (course && other.course),
              `${day}/${at}: ${subject}`,
            );
            taken.set(`${day}/${at}/${week}`, { course });
          }
        }
      }
    });
  }
});
