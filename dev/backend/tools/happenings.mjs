/*
 * Lets someone else act, to see live updates arrive. Another member of the
 * group signs in and uses the API, so permissions, checks and notices are the
 * real ones.
 */
import { abWeekOf, addDays } from '../../seed/calendar.mjs';
import { DATABASES, withClient } from '../databases.mjs';
import { signIn } from './sign-in.mjs';

const WEEKDAY_MS = 86_400_000;

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const isoDay = (date) => date.toLocaleDateString('sv-SE');

async function actor(config, groupId, exceptUserId) {
  return withClient(config, DATABASES.api, async (db) => {
    const { rows } = await db.query(
      `SELECT ur.user_id AS id, u.name FROM user_roles ur
       JOIN users u ON u.id = ur.user_id
       JOIN groups g ON g.id = ur.tenant_id
       WHERE ur.tenant_id = $1 AND ur.user_id IS DISTINCT FROM $2
         AND (ur.role_id = 2 OR g.owner_id = ur.user_id)
         AND NOT EXISTS (SELECT 1 FROM banned_users b WHERE b.user_id = ur.user_id)
       ORDER BY ur.user_id = g.owner_id DESC LIMIT 1`,
      [groupId, exceptUserId],
    );
    if (!rows[0])
      throw new Error('No other admin in this group could do that.');
    return rows[0];
  });
}

async function apiAs(config, user) {
  const cookies = await signIn(config, user.id, {
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X)',
    ip: '91.12.44.17',
  });
  return async (method, path, body) => {
    const response = await fetch(
      `http://127.0.0.1:${config.ports.api}${path}`,
      {
        method,
        headers: {
          cookie: cookies[0].split(';')[0],
          origin: config.appOrigin,
          'x-forwarded-for': '91.12.44.17',
          ...(body && { 'content-type': 'application/json' }),
        },
        body: body && JSON.stringify(body),
      },
    );
    const text = await response.text();
    if (!response.ok)
      throw new Error(`${method} ${path}: ${response.status} ${text}`);
    return text ? JSON.parse(text) : null;
  };
}

const HAPPENINGS = {
  task: {
    label: 'adds a task',
    async run(api, group) {
      const subjects = await api('GET', `/groups/${group}/schedule/subjects`);
      const subject = pick(subjects);
      const due = new Date(Date.now() + 3 * WEEKDAY_MS);
      await api('POST', `/groups/${group}/items`, {
        category: 'assignment',
        type: 'homework',
        title: `${pick(['s.', 'S. ', 'Buch s'])}${20 + Math.floor(Math.random() * 150)} nr ${1 + Math.floor(Math.random() * 9)}`,
        description: pick(['', 'bis morgen!!', 'hat jmd ein foto davon?']),
        subject: subject ? { subjectId: subject.id } : { customName: 'Mathe' },
        dueDate: new Date(
          due.getFullYear(),
          due.getMonth(),
          due.getDate(),
        ).toISOString(),
        confirmDuplicate: true,
        confirmExamConflict: true,
      });
    },
  },
  note: {
    label: 'adds a note',
    async run(api, group) {
      const subject = pick(
        await api('GET', `/groups/${group}/schedule/subjects`),
      );
      await api('POST', `/groups/${group}/notes`, {
        title: pick([
          'tafel heute',
          'zusammenfassung (unvollständig)',
          'mitschrift 3. std',
        ]),
        content: '- punkt 1\n- punkt 2\n- dann hat es geklingelt',
        subject: subject ? { subjectId: subject.id } : { customName: 'Mathe' },
      });
    },
  },
  announcement: {
    label: 'announces something important',
    run: (api, group) =>
      api('POST', `/groups/${group}/admin/announcements`, {
        content: pick([
          'SPORT FÄLLT AUS',
          'treffen uns vor der aula nicht drinnen',
          'wer hat meine jacke',
        ]),
        important: true,
      }),
  },
  cancelled: {
    label: 'cancels the next lesson',
    async run(api, group) {
      const { lessons, abWeeks } = await api(
        'GET',
        `/groups/${group}/schedule`,
      );
      if (!lessons.length) throw new Error('This group has no lessons.');
      const now = new Date();
      const today = now.getDay() || 7;
      const minutes = now.getHours() * 60 + now.getMinutes();
      // Roughly: a lesson of today counts until its slot began.
      const ahead = (lesson) => {
        let days = (lesson.day - today + 7) % 7;
        if (days === 0 && minutes > 7 * 60 + 50 + (lesson.slot - 1) * 50) {
          days += 7;
        }
        const isOtherWeek =
          lesson.abWeek &&
          lesson.abWeek !== abWeekOf(addDays(now, days), abWeeks);
        return (isOtherWeek ? days + 7 : days) * 100 + lesson.slot;
      };
      const next = [...lessons].sort((a, b) => ahead(a) - ahead(b))[0];
      const date = new Date(
        now.getTime() + Math.floor(ahead(next) / 100) * WEEKDAY_MS,
      );
      const monday = new Date(
        date.getTime() - ((date.getDay() || 7) - 1) * WEEKDAY_MS,
      );
      await api('PUT', `/groups/${group}/admin/schedule/subs`, {
        lessonId: next.id,
        weekStart: isoDay(monday),
        cancelled: true,
      });
    },
  },
};

export const happenings = Object.entries(HAPPENINGS).map(([id, { label }]) => ({
  id,
  label,
}));

export async function happen(config, what, groupId, exceptUserId) {
  if (!(what in HAPPENINGS)) throw new Error(`Unknown: ${what}`);
  const user = await actor(config, groupId, exceptUserId);
  await HAPPENINGS[what].run(await apiAs(config, user), groupId);
  return `${user.name} ${HAPPENINGS[what].label}`;
}
