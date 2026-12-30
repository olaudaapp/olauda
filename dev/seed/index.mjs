/*
 * Fills two freshly migrated databases with the groups of pupils who never
 * read a style guide. Everything is relative to now and otherwise the same on
 * every reset.
 */
import { createHash } from 'node:crypto';
import { addAccounts } from './accounts.mjs';
import {
  ANNOUNCEMENTS,
  CHANGES,
  HOMEWORK,
  NOTES,
  UPCOMING,
} from './content-class.mjs';
import {
  EIGHTH_TASKS,
  FRENCH_ANNOUNCEMENTS,
  FRENCH_TASKS,
  YEAR_ANNOUNCEMENTS,
  YEAR_NOTES,
  YEAR_TASKS,
} from './content-others.mjs';
import { SeedFiles } from './files.mjs';
import { GroupSeed } from './group.mjs';
import { PERSONAS, classmates } from './people.mjs';
import * as platform from './platform.mjs';
import { id, linkToken } from './random.mjs';
import { Rows } from './rows.mjs';
import {
  FRENCH_CLASS,
  HALF_ENTERED_CLASS,
  SCHOOL_CLASS,
  SCHOOL_CLASS_BEFORE,
  SCHOOL_CLASS_NEXT,
  YEAR_GROUP,
} from './timetables.mjs';

export const PEOPLE = 190;
const HOUR_MS = 3_600_000;

const SAMPLE_SOLUTION = `### Nr. 3
a) f(x) = (x - 3)² - 4, S(3 | -4), Nullstellen x = 1 und x = 5
b) f(x) = (x + 1)² - 9, S(-1 | -9), Nullstellen x = 2 und x = -4
c) f(x) = (x - 2)², S(2 | 0), Nullstelle x = 2
d) f(x) = 2(x - 2)² - 8, S(2 | -8), Nullstellen x = 0 und x = 4

### Nr. 5
h(t) = -5t² + 10t + 1,8 = -5(t - 1)² + 6,8
Der Ball ist nach 1 s am höchsten Punkt, dort ist er 6,8 m hoch.`;

/** `[subject, course, title, description, category, type, lesson]` */
const task = ([
  subject,
  course,
  title,
  description,
  category,
  type,
  lesson,
]) => ({
  subject,
  course: course ?? undefined,
  title,
  description,
  category,
  type,
  lesson,
  ...(category === 'exam' && type === 'written_exam' && { length: 90 }),
  ...(type === 'presentation' && { range: 7, inLessons: true }),
});

function addGroups({ rows, files, people, now }) {
  const person = (key) => people.find((p) => p.key === key);
  const others = people.filter((p) => !p.for);
  const zoe = person('zoe');
  let taken = 0;
  const more = (count) =>
    others.slice(taken, (taken += count)).map((user) => ({ user }));
  const group = (key, ageDays, members, options) =>
    new GroupSeed(rows, { key, now, files, ageDays, members, ...options });

  const pupils = more(22);
  const tenth = group(
    '10b',
    121,
    [
      { user: person('jonas') },
      { user: person('berger'), role: 'admin' },
      { user: person('emily'), role: 'moderator' },
      { user: person('ben') },
      { user: person('kaan'), muted: true },
      { user: person('tarek') },
      { user: zoe },
      ...pupils,
    ],
    {
      name: '10b ☠️',
      timetable: SCHOOL_CLASS,
      earlier: { timetable: SCHOOL_CLASS_BEFORE, weeks: 6 },
      // Later than any task is due, so all of them fall on lessons.
      next: { timetable: SCHOOL_CLASS_NEXT, weeks: 6 },
    },
  );
  tenth.addPastHomework(HOMEWORK, 10);
  tenth.addUpcoming(
    UPCOMING.map((entry) => ({
      ...entry,
      solution: entry.solution && SAMPLE_SOLUTION,
    })),
  );
  tenth.addNotes(NOTES);
  tenth.addAnnouncements(ANNOUNCEMENTS);
  tenth.addChanges(CHANGES);
  tenth.addShortDays([-10, 9]);
  rows.add('days_off', {
    tenant_id: tenth.id,
    name: 'päd. Tag (lehrer haben fortbildung)',
    start_date: new Date(now.getTime() + 19 * 24 * HOUR_MS),
    end_date: new Date(now.getTime() + 19 * 24 * HOUR_MS),
  });

  const year = group(
    'q1',
    128,
    [
      { user: person('aylin') },
      { user: person('paula'), role: 'admin' },
      { user: person('lina'), setUp: false },
      { user: zoe, role: 'moderator' },
      ...more(92).map((member, i) => ({ ...member, setUp: i % 9 !== 4 })),
    ],
    {
      name: 'Q1 Stufe (ABI 28)',
      group_type: 'abitur',
      dalton_enabled: true,
      timetable: YEAR_GROUP,
      permissions: { manage_schedule_changes: 'user', create_items: 'user' },
    },
  );
  year.addUpcoming(YEAR_TASKS.map(task));
  year.addNotes(
    YEAR_NOTES.map(([subject, course, topic, title, content]) => ({
      subject,
      course,
      topic,
      title,
      content,
    })),
  );
  year.addAnnouncements(YEAR_ANNOUNCEMENTS);
  year.addChanges([
    { week: 0, lesson: [1, 1], course: 'WIN', cancelled: true },
    { week: 0, lesson: [3, 4], course: 'KRÄ', room: 'C305' },
    { week: 0, lesson: [5, 4], course: 'RIC', cancelled: true },
    { week: 1, lesson: [2, 1], course: 'DOG', room: 'Aula' },
    { week: 1, lesson: [4, 2], course: 'ADL', cancelled: true },
  ]);

  const eighth = group(
    '8a',
    17,
    [{ user: more(1)[0].user }, { user: zoe }, ...more(8)],
    {
      name: '8a',
      timetable: HALF_ENTERED_CLASS,
      holiday_country: null,
      holiday_subdivision: null,
    },
  );
  eighth.addUpcoming(EIGHTH_TASKS.map(task));

  const french = group(
    '2nde4',
    96,
    [{ user: person('chloe') }, { user: zoe }, ...more(24)],
    {
      name: '2nde 4 (les meilleurs)',
      timetable: FRENCH_CLASS,
      holiday_country: 'FR',
      holiday_subdivision: null,
    },
  );
  french.addUpcoming(FRENCH_TASKS.map(task));
  french.addAnnouncements(FRENCH_ANNOUNCEMENTS);

  const mathHelp = group(
    'mathe',
    33,
    [
      { user: person('jonas') },
      { user: person('ben') },
      { user: zoe },
      ...pupils.slice(0, 4).map(({ user }) => ({ user })),
    ],
    { name: 'mathe überleben 💀📉' },
  );
  mathHelp.addUpcoming([
    {
      custom: 'Mathe',
      days: 2,
      type: 'homework',
      title: 'alle: s.84-86 rechnen und bilder schicken',
      description: '',
    },
    {
      custom: 'treffen',
      days: 3,
      title: 'bib 15:30',
      description: 'wer kommt? ich / ben / vllt ole',
    },
  ]);
  mathHelp.addNotes([
    {
      custom: 'Mathe',
      title: 'merksätze',
      content: 'minus mal minus = plus\n\nklammer VOR punkt VOR strich',
      topic: null,
    },
  ]);

  const bio = group(
    'bioreferat',
    74,
    [
      { user: person('emily') },
      { user: person('jonas') },
      { user: zoe },
      { user: pupils[2].user },
    ],
    { name: 'Bio referat zelle' },
  );
  bio.addNotes([
    {
      custom: 'Bio',
      title: 'wer macht was',
      content:
        'emily: einleitung + folien\njonas: mitochondrien\nzoe: quiz\n4. person: ???',
      topic: null,
    },
  ]);
  bio.addAnnouncements([{ ago: 1300, by: 'emily', text: '1- 🎉🎉🎉' }]);

  const old = group(
    '10b-alt',
    310,
    [
      { user: pupils[0].user },
      { user: person('jonas') },
      { user: zoe },
      ...pupils.slice(3, 11).map(({ user }) => ({ user })),
    ],
    {
      name: '10b (ALT!!! bitte nicht mehr benutzen, neue gruppe heißt auch 10b)',
    },
  );
  old.addAnnouncements([
    { ago: 2900, text: 'neue gruppe! link ist im whatsapp' },
  ]);

  group('leer', 1, [{ user: more(1)[0].user }], { name: 'Testgruppe asdf' });
  const nitro = group('nitro', 9, [{ user: person('gebannt') }, ...more(3)], {
    name: 'GRATIS NITRO 🎁 beitreten',
    banned_at: new Date(now.getTime() - 60 * HOUR_MS),
  });

  addInvites(rows, tenth, now);
  addShare(rows, tenth, now);
  addPictures({
    rows,
    files,
    groups: [
      [tenth, 'classPicture'],
      [year, 'yearPicture'],
    ],
  });
  return { tenth, year, nitro };
}

function addInvites(rows, group, now) {
  const invite = (name, createdHoursAgo, expiresInHours, rest = {}) =>
    rows.add('group_invites', {
      id: id('invite', name),
      token: linkToken('invite', name),
      tenant_id: group.id,
      created_by: group.members[0].user.id,
      created_at: new Date(now.getTime() - createdHoursAgo * HOUR_MS),
      expires_at: new Date(now.getTime() + expiresInHours * HOUR_MS),
      ...rest,
    });
  invite('open', 20, 148, { max_uses: 30, use_count: 4 });
  invite('nearly used up', 50, 90, { max_uses: 5, use_count: 4 });
  invite('expired', 400, -232, { max_uses: 30, use_count: 11 });
  invite('revoked', 90, 78, {
    max_uses: 10,
    revoked_at: new Date(now.getTime() - 80 * HOUR_MS),
    revoked_by: group.members[1].user.id,
  });
}

/** So a task's menu offers to stop sharing it. */
function addShare(rows, group, now) {
  const task = rows
    .get('items')
    .findLast(({ tenant_id }) => tenant_id === group.id);
  rows.add('share_links', {
    token_hash: createHash('sha256')
      .update(linkToken('share', group.key))
      .digest('hex'),
    tenant_id: group.id,
    item_id: task.id,
    created_by: group.members[3].user.id,
    created_at: new Date(now.getTime() - 5 * HOUR_MS),
    expires_at: new Date(now.getTime() + 163 * HOUR_MS),
  });
}

function addPictures({ rows, files, groups }) {
  for (const [group, picture] of groups) {
    const avatar = files.picture(
      picture,
      'group_avatar',
      `group/${group.key}`,
      group.members[0].user.id,
      group.createdAt,
    );
    rows.get('groups').find((row) => row.id === group.id).avatar_id = avatar;
  }
}

const APP_TABLES = [
  'users',
  'assets',
  'groups',
  'user_roles',
  'subjects',
  'courses',
  'timetables',
  'lessons',
  'timetable_lessons',
  'user_courses',
  'schedule_subs',
  'days_off',
  'short_days',
  'items',
  'item_attachments',
  'item_solutions',
  'keep_checked',
  'pinned_items',
  'user_item_visibility',
  'notes',
  'note_attachments',
  'announcements',
  'user_announcement_read_status',
  'homework_lessons',
  'homework_answers',
  'group_invites',
  'share_links',
  'group_mutes',
  'banned_users',
  'reports',
  'report_attachments',
  'system_announcements',
  'system_announcement_reads',
  'user_activity',
  'server_memory_samples',
  'table_sizes',
  'database_backups',
  'security_events',
  'worker_heartbeats',
];
const AUTH_TABLES = [
  'accounts',
  'oauth_accounts',
  'passkeys',
  'mfa_recovery_codes',
  'agent_clients',
  'agent_grants',
  'refresh_tokens',
  'security_events',
  'network_blocks',
  'table_sizes',
  'database_backups',
  'worker_heartbeats',
];

/** Everything to write, without writing it. */
export function buildSeed({ store, secrets, now }) {
  const app = new Rows();
  const auth = new Rows();
  const files = new SeedFiles(app, store);
  const people = addAccounts({
    app,
    auth,
    files,
    people: [...PERSONAS, ...classmates(PEOPLE - PERSONAS.length)],
    now,
    secrets,
  });
  const person = (key) => people.find((p) => p.key === key);
  const { tenth, nitro } = addGroups({ rows: app, files, people, now });
  platform.addMarkActivity(app, now);
  platform.addActivity(app, people, now);
  platform.addSignIns(auth, people, now);
  platform.addSignInTroubles(auth, people, now);
  platform.addAssistant(auth, person('zoe'), now);
  const decided = platform.addReports(app, tenth, people, person('admin'), now);
  platform.addAnnouncements(app, people, person('admin'), now);
  platform.addAdminLog(app, {
    admin: person('admin'),
    banned: person('gebannt'),
    signedOut: person('ben'),
    bannedGroup: nitro,
    ...decided,
    now,
  });
  platform.addServerHistory({ app, auth, now });
  return { app, auth, people };
}

/** `appDb` and `authDb` are connected clients of empty, migrated databases. */
export async function seed({
  appDb,
  authDb,
  store,
  secrets,
  now = new Date(),
}) {
  const { app, auth, people } = buildSeed({ store, secrets, now });
  await inTransaction(appDb, async () => {
    // Memory samples and sizes the server recorded since it started.
    await appDb.query('DELETE FROM server_memory_samples');
    await appDb.query('DELETE FROM table_sizes');
    await appDb.query('DELETE FROM worker_heartbeats');
    await app.write(appDb, APP_TABLES);
    // Users and their pictures name each other.
    await appDb.query(
      `UPDATE users SET avatar_id = picture.asset FROM (
         SELECT * FROM json_to_recordset($1) AS p(id uuid, asset uuid)
       ) picture WHERE users.id = picture.id`,
      [
        JSON.stringify(
          people
            .filter((p) => p.avatarId)
            .map((p) => ({ id: p.id, asset: p.avatarId })),
        ),
      ],
    );
    await appDb.query(
      `UPDATE users SET last_active_group_id = (
         SELECT tenant_id FROM user_roles
         WHERE user_id = users.id AND tenant_id IS NOT NULL
         ORDER BY (SELECT count(*) FROM items WHERE items.tenant_id = user_roles.tenant_id) DESC
         LIMIT 1
       )`,
    );
  });
  await inTransaction(authDb, async () => {
    // Its first ones date from today in UTC, which just after midnight is a
    // day the start data has as well.
    await authDb.query('DELETE FROM table_sizes');
    // Sessions from the past are no news to the API.
    await authDb.query('ALTER TABLE refresh_tokens DISABLE TRIGGER USER');
    await auth.write(authDb, AUTH_TABLES);
    await authDb.query('ALTER TABLE refresh_tokens ENABLE TRIGGER USER');
  });
  const forgotten = [...app.left, ...auth.left];
  if (forgotten.length) throw new Error(`Not written: ${forgotten.join(', ')}`);
  await Promise.all([appDb.query('ANALYZE'), authDb.query('ANALYZE')]);
}

async function inTransaction(db, work) {
  await db.query('BEGIN');
  try {
    await work();
    await db.query('COMMIT');
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }
}
