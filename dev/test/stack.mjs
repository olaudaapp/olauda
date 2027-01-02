/*
 * Checks a running stack the way a browser uses it: every seeded situation
 * signs in, each outside service is reached through the servers, saving works
 * on the real Postgres, and events travel all the way.
 */
import { createHash, randomBytes } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { isDeepStrictEqual } from 'node:util';
import { PASSWORD } from '../config.mjs';
import { linkToken } from '../seed/random.mjs';
import { authenticatorCode, document, newPasskey, png } from './fixtures.mjs';

const isoDate = (day) =>
  [day.getFullYear(), day.getMonth() + 1, day.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');

const cookies = (response) =>
  response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');

export async function checkStack(config) {
  const failures = [];
  const check = async (name, work) => {
    const started = performance.now();
    try {
      await work();
      console.log(
        `  ok    ${name} (${Math.round(performance.now() - started)} ms)`,
      );
    } catch (error) {
      failures.push(name);
      console.log(`  FAIL  ${name}\n        ${error.message}`);
    }
  };
  const expect = (condition, message) => {
    if (!condition) throw new Error(message);
  };

  const request = async (origin, method, path, { cookie, body } = {}) => {
    const response = await fetch(`${origin}${path}`, {
      method,
      redirect: 'manual',
      headers: {
        ...(cookie && { cookie }),
        ...(method !== 'GET' && { origin }),
        ...(body && { 'content-type': 'application/json' }),
      },
      body: body && JSON.stringify(body),
    });
    return response;
  };
  const tools = (method, path, options) =>
    request(config.appOrigin, method, `/__dev${path}`, options);
  const signIn = async (key) => {
    const response = await tools('POST', '/sign-in', {
      body: { email: `${key}@olauda.test` },
    });
    expect(
      response.ok,
      `Signing in as ${key}: ${await response.clone().text()}`,
    );
    return cookies(response);
  };
  const api = async (cookie, method, path, body) => {
    const response = await request(config.appOrigin, method, `/api${path}`, {
      cookie,
      body,
    });
    const text = await response.text();
    expect(
      response.ok,
      `${method} ${path}: ${response.status} ${text.slice(0, 300)}`,
    );
    return text ? JSON.parse(text) : null;
  };

  /** The access token of a native app, signed in as whom the browser is. */
  const signInToApp = async (cookie) => {
    const verifier = randomBytes(32).toString('base64url');
    const app = {
      client_id: 'olauda-native',
      redirect_uri: `${config.appOrigin}/app/callback`,
    };
    const authorize = new URLSearchParams({
      ...app,
      response_type: 'code',
      scope: 'openid email offline_access',
      state: 'state',
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
    });
    const asked = await request(
      config.authOrigin,
      'GET',
      `/authorize?${authorize}`,
      { cookie },
    );
    const location = asked.headers.get('location');
    const code = location && new URL(location).searchParams.get('code');
    expect(code, `No code: ${asked.status} ${location}`);
    const answer = await fetch(`${config.authOrigin}/token`, {
      method: 'POST',
      body: new URLSearchParams({
        ...app,
        grant_type: 'authorization_code',
        code,
        code_verifier: verifier,
      }),
    });
    const tokens = await answer.json();
    expect(answer.ok, JSON.stringify(tokens));
    return tokens.access_token;
  };

  console.log(`Checking ${config.appOrigin}`);
  const state = await (await tools('GET', '/state')).json();
  const jonas = await signIn('jonas');
  const admin = await signIn('admin');
  const { user } = await (
    await tools('GET', '/state', { cookie: jonas })
  ).json();
  const tenth = user.groups.find(({ name }) => name.startsWith('10b ☠'));

  await check('both web apps are served', async () => {
    for (const origin of [config.appOrigin, config.authOrigin]) {
      const page = await (await fetch(origin)).text();
      expect(page.includes('/__dev/panel.mjs'), `${origin} has no dev tools`);
    }
  });
  for (const { key } of state.personas) {
    await check(`${key} signs in and loads their groups`, async () => {
      if (key === 'gebannt') {
        const response = await tools('POST', '/sign-in', {
          body: { email: 'gebannt@olauda.test' },
        });
        return expect(!response.ok, 'A banned account got in');
      }
      const cookie = await signIn(key);
      await api(cookie, 'GET', '/auth/me');
      const { user: own } = await (
        await tools('GET', '/state', { cookie })
      ).json();
      const groups = own.groups;
      for (const { id } of groups) {
        for (const part of [
          '',
          '/items',
          '/notes',
          '/schedule',
          '/announcements',
          '/schedule/subjects',
          '/members',
        ]) {
          await api(cookie, 'GET', `/groups/${id}${part}`);
        }
      }
    });
  }
  await check(
    'superadmin pages: server, emails, databases, jobs, security',
    async () => {
      const metrics = await api(
        admin,
        'GET',
        '/admin/server-metrics?range=24h',
      );
      expect(
        metrics.load?.cpu.some(({ value }) => value > 0 && value <= 100),
        `No CPU load: ${metrics.loadError}`,
      );
      expect(metrics.disk?.usedBytes < metrics.disk?.totalBytes, 'No disk');
      expect(
        metrics.memory.filter(({ value }) => value).length > 200,
        'Gaps in the memory chart',
      );
      const emails = await api(admin, 'GET', '/admin/emails/activity');
      expect(emails.days.length === 28, 'Not 28 days of emails');
      const quota = await api(admin, 'GET', '/admin/emails/quota');
      expect(quota.daily?.limit > 0, 'No daily email limit');
      const databases = await api(admin, 'GET', '/admin/database');
      expect(databases.app.slowQueries, 'pg_stat_statements is missing');
      expect(
        databases.auth.slowQueries?.every(({ totalMs }) => totalMs >= 0),
        'No total time of the slow queries',
      );
      expect(
        databases.app.backups?.length || databases.app.latestBackup,
        'No backup',
      );
      const jobs = await api(admin, 'GET', '/admin/background-jobs');
      const late = jobs.filter(({ overdueCount }) => overdueCount > 0);
      expect(
        late.length === 0,
        `Overdue: ${late.map(({ job }) => job).join(', ')}`,
      );
    },
  );
  await check('superadmin pages: users, groups, reports, events', async () => {
    const stats = await api(admin, 'GET', '/admin/stats');
    expect(
      stats.reportCount === 6 && stats.oldestReportAt,
      `Open cases: ${stats.reportCount}`,
    );
    const { items: reports } = await api(
      admin,
      'GET',
      '/admin/reports?status=open',
    );
    const contested = reports.filter(
      ({ itemTitle }) => itemTitle === 'referate weimarer republik',
    );
    expect(contested.length === 3, `Reported by ${contested.length}`);
    expect(contested[0].authorUpheldCount === 1, 'No upheld report before');
    expect(
      reports.some(({ automatic }) => automatic) &&
        reports.some(({ contentDeleted }) => contentDeleted) &&
        reports.some(({ reporterDismissedCount }) => reporterDismissedCount),
      'A kind of report is missing',
    );

    const { items: found } = await api(
      admin,
      'GET',
      `/admin/users?search=${encodeURIComponent('Jonas Brandt')}`,
    );
    expect(found[0]?.groupCount === 4, JSON.stringify(found));
    expect(found[0].lastActiveAt, 'Never active');
    const jonasDetails = await api(admin, 'GET', `/admin/users/${found[0].id}`);
    expect(
      jonasDetails.signIn.hasPassword && jonasDetails.lastLoginAt,
      JSON.stringify(jonasDetails),
    );

    const { items: groups } = await api(
      admin,
      'GET',
      '/admin/groups?status=banned',
    );
    expect(groups.length === 1 && groups[0].bannedAt, JSON.stringify(groups));
    const members = await api(
      admin,
      'GET',
      `/admin/groups/${tenth.id}/members`,
    );
    expect(
      members[0].role === 'owner' && members.some(({ muted }) => muted),
      JSON.stringify(members.slice(0, 3)),
    );

    const anomalies = await api(
      admin,
      'GET',
      '/admin/security/anomalies?range=24h',
    );
    const open = anomalies.networks.find(({ blocked }) => !blocked);
    expect(
      open?.successes === 2 && open.lastAttemptAt,
      JSON.stringify(anomalies.networks),
    );
    const locked = anomalies.accounts.find(({ lockouts }) => lockouts);
    expect(locked?.lastAttemptAt, JSON.stringify(anomalies.accounts));
    const signIns = await Promise.all(
      anomalies.accounts.map(({ userId }) =>
        api(admin, 'GET', `/admin/users/${userId}`),
      ),
    );
    expect(
      signIns.some(({ signIn }) => signIn.lockedUntil),
      'No account is locked',
    );
    const { items: events } = await api(
      admin,
      'GET',
      `/admin/events?ip=${encodeURIComponent('80.152.33.0/24')}`,
    );
    expect(
      events.length &&
        events.every(({ ipAddress }) => ipAddress === '80.152.33.21'),
      `By network: ${events.length}`,
    );
  });
  await check('signing a member out everywhere', async () => {
    const ben = await signIn('ben');
    const { items } = await api(admin, 'GET', '/admin/users?search=Ben💀');
    await api(admin, 'DELETE', `/admin/users/${items[0].id}/sessions`);
    const me = await api(ben, 'GET', '/auth/me');
    expect(me === null, `Still signed in: ${JSON.stringify(me)}`);
    const left = await api(
      admin,
      'GET',
      `/admin/users/${items[0].id}/sessions`,
    );
    expect(left.length === 0, `${left.length} sessions left`);
  });
  await check('uploaded and seeded files load', async () => {
    const items = await api(jonas, 'GET', `/groups/${tenth.id}/items`);
    const urls =
      JSON.stringify(items).match(
        /http:\/\/localhost:\d+\/outside\/cloudinary\/[^"]+/g,
      ) ?? [];
    expect(urls.length > 5, `Only ${urls.length} file links`);
    for (const url of new Set(urls)) {
      const response = await fetch(url);
      expect(response.ok, `${response.status} ${url}`);
    }
  });
  await check('saving the schedule', async () => {
    const lessonsNow = async () =>
      (await api(jonas, 'GET', `/groups/${tenth.id}/admin/schedule`)).lessons;
    const [group, [first, ...others]] = await Promise.all([
      api(jonas, 'GET', `/groups/${tenth.id}`),
      lessonsNow(),
    ]);
    await api(jonas, 'PUT', `/groups/${tenth.id}/admin/schedule`, {
      lessons: [{ ...first, room: 'Neubau 1' }, ...others],
      scheduleConfig: group.scheduleConfig,
    });
    const saved = await lessonsNow();
    expect(
      saved.length === others.length + 1 &&
        saved.find(({ id }) => id === first.id)?.room === 'Neubau 1',
      'Not saved',
    );
  });
  await check('A and B weeks decide which weeks have a lesson', async () => {
    const chloe = await signIn('chloe');
    const { user: owner } = await (
      await tools('GET', '/state', { cookie: chloe })
    ).json();
    const group = `/groups/${owner.groups[0].id}`;
    const schedule = () => api(chloe, 'GET', `${group}/schedule`);
    const setAbWeeks = (abWeeks) =>
      api(chloe, 'PUT', `${group}/admin/schedule/ab-weeks`, { abWeeks });
    const { url } = await api(chloe, 'PUT', `${group}/schedule/calendar-feed`);
    const daysInCalendar = async (lessonId) => {
      const feed = await fetch(
        `${config.appOrigin}/api/calendar/${url.split('/').at(-1)}`,
      );
      const events = (await feed.text()).replaceAll('\r\n ', '');
      return [
        ...events.matchAll(new RegExp(`UID:${lessonId}-(\\d{8})@`, 'g')),
      ].map(([, day]) => day);
    };
    const weeksOf = ({ lessons }) =>
      Object.fromEntries(lessons.map(({ id, abWeek }) => [id, abWeek ?? null]));

    const before = await schedule();
    const lesson = before.lessons.find(({ abWeek }) => abWeek === 'A');
    try {
      const days = await daysInCalendar(lesson.id);
      const [{ from }] = before.abWeeks;
      await setAbWeeks([{ from, week: 'B' }]);
      const swapped = await daysInCalendar(lesson.id);
      expect(
        days.length > 3 &&
          swapped.length > 3 &&
          !swapped.some((day) => days.includes(day)),
        `In A weeks ${days}, swapped ${swapped}`,
      );

      await setAbWeeks(null);
      const off = await schedule();
      expect(
        !off.abWeeks && off.lessons.every(({ abWeek }) => !abWeek),
        'Lessons still have a week',
      );
      await setAbWeeks(before.abWeeks);
      // As the native apps that predate A and B weeks save it.
      const { scheduleConfig } = await api(chloe, 'GET', group);
      await api(chloe, 'PUT', `${group}/admin/schedule`, {
        lessons: before.lessons.map(({ abWeek: _, ...rest }) => rest),
        scheduleConfig,
      });
      const after = await schedule();
      expect(
        JSON.stringify(after.abWeeks) === JSON.stringify(before.abWeeks) &&
          isDeepStrictEqual(weeksOf(after), weeksOf(before)),
        'Lessons lost their weeks',
      );
    } finally {
      await setAbWeeks(before.abWeeks);
      await api(chloe, 'DELETE', `${group}/schedule/calendar-feed`);
    }
  });
  await check('a new group keeps its times until it has lessons', async () => {
    const { id } = await api(jonas, 'POST', '/groups', {
      groupName: 'einrichten test',
      groupType: 'regular',
    });
    try {
      const scheduleConfig = {
        startTime: '08:15',
        totalSlots: 6,
        lessonDurationMins: 45,
        breaks: { 2: 20 },
        dayBreaks: {},
      };
      const times = { scheduleConfig, schoolDays: [1, 2, 3, 4] };
      await api(jonas, 'PUT', `/groups/${id}/admin/schedule/times`, times);
      const group = await api(jonas, 'GET', `/groups/${id}`);
      expect(
        group.scheduleConfig.startTime === '08:15' &&
          group.schoolDays.length === 4,
        `Not saved: ${JSON.stringify(group.scheduleConfig)}`,
      );

      const { id: subjectId } = await api(
        jonas,
        'POST',
        `/groups/${id}/admin/subjects`,
        { name: 'Test', category: 'core' },
      );
      await api(jonas, 'PUT', `/groups/${id}/admin/schedule`, {
        lessons: [{ day: 1, slot: 1, duration: 1, subjectId }],
        scheduleConfig,
      });
      const refused = await request(
        config.appOrigin,
        'PUT',
        `/api/groups/${id}/admin/schedule/times`,
        { cookie: jonas, body: times },
      );
      expect(refused.status === 400, `With lessons: ${refused.status}`);
    } finally {
      await api(jonas, 'DELETE', `/groups/${id}`);
    }
  });
  await check(
    'a timetable from a later day leaves the others alone',
    async () => {
      const { id } = await api(jonas, 'POST', '/groups', {
        groupName: 'stundenplan ab morgen',
        groupType: 'regular',
      });
      const schedule = `/groups/${id}/admin/schedule`;
      try {
        const { id: subjectId } = await api(
          jonas,
          'POST',
          `/groups/${id}/admin/subjects`,
          { name: 'Test', category: 'core' },
        );
        const lesson = { day: 1, slot: 1, duration: 1, subjectId };
        const save = (lessons, when) =>
          api(jonas, 'PUT', schedule, {
            lessons,
            scheduleConfig: {
              startTime: '08:00',
              totalSlots: 6,
              lessonDurationMins: 45,
              breaks: {},
              dayBreaks: {},
            },
            ...when,
          });
        const versions = async () =>
          (await api(jonas, 'GET', `${schedule}/timetables`)).lessons.map(
            ({ slot, room, validFrom, validUntil }) =>
              [slot, room, validFrom, validUntil].map((value) => value ?? null),
          );
        const today = isoDate(new Date());
        const tomorrow = isoDate(new Date(Date.now() + 24 * 60 * 60 * 1000));

        const { timetableId } = await save([lesson]);
        const { timetableId: comingId } = await save([{ ...lesson, slot: 2 }], {
          timetableId,
          startsOn: tomorrow,
        });
        // As the native apps that predate timetables ahead save it.
        await save([{ ...lesson, room: 'A1' }]);
        const both = await versions();
        expect(
          isDeepStrictEqual(both, [
            [1, 'A1', null, today],
            [2, null, tomorrow, null],
          ]),
          `Both: ${JSON.stringify(both)}`,
        );

        await api(jonas, 'DELETE', `${schedule}/timetables/${comingId}`);
        const left = await versions();
        expect(
          isDeepStrictEqual(left, [[1, 'A1', null, null]]),
          `Left: ${JSON.stringify(left)}`,
        );
      } finally {
        await api(jonas, 'DELETE', `/groups/${id}`);
      }
    },
  );
  await check('a second written exam on a day is asked about', async () => {
    const examsIn = async (holidayRegion, settings) => {
      const { id } = await api(jonas, 'POST', '/groups', {
        groupName: 'klausuren test',
        holidayRegion,
      });
      const add = (customName) =>
        request(config.appOrigin, 'POST', `/api/groups/${id}/items`, {
          cookie: jonas,
          body: {
            category: 'exam',
            type: 'written_exam',
            title: `Klausur ${customName}`,
            subject: { customName },
            dueDate: new Date(Date.now() + 20 * 86_400_000).toISOString(),
            confirmDuplicate: true,
          },
        });
      try {
        if (settings) {
          await api(jonas, 'PATCH', `/groups/${id}/admin/settings`, settings);
        }
        expect((await add('Chemie')).status === 201, 'The first is refused');
        const second = await add('Erdkunde');
        return second.status === 201 ? 'added' : (await second.json()).code;
      } finally {
        await api(jonas, 'DELETE', `/groups/${id}`);
      }
    };
    const berlin = { country: 'DE', subdivision: 'DE-BE' };
    const answers = await Promise.all([
      examsIn(berlin),
      examsIn(berlin, { limitsExams: false }),
      // No law limits them there, though a group may.
      examsIn({ country: 'FR' }),
      examsIn({ country: 'FR' }, { limitsExams: true }),
    ]);
    expect(
      answers.join() === 'EXAM_CONFLICT,added,added,EXAM_CONFLICT',
      answers.join(),
    );
  });
  await check('a lesson ahead asks about its homework only once', async () => {
    const ben = await signIn('ben');
    const { lessons } = await api(ben, 'GET', `/groups/${tenth.id}/schedule`);
    const homeworkOf = (lessonId, date) =>
      api(
        ben,
        'GET',
        `/groups/${tenth.id}/suggestions/lesson-homework?lessonId=${lessonId}&date=${date}`,
      );
    const week = Array.from({ length: 7 }, (_, ahead) => {
      const day = new Date();
      day.setDate(day.getDate() + ahead + 1);
      return { date: isoDate(day), weekday: day.getDay() || 7 };
    });
    for (const { date, weekday } of week) {
      for (const { id } of lessons.filter(({ day }) => day === weekday)) {
        const { question } = await homeworkOf(id, date);
        if (!question) continue;
        await api(
          ben,
          'PUT',
          `/groups/${tenth.id}/suggestions/homework-answer`,
          {
            lessonId: question.lessonId,
            lessonDate: question.lessonDate,
            answer: 'yes',
          },
        );
        const answered = await homeworkOf(id, date);
        return expect(
          !answered.question && answered.homework === 'missing',
          `Afterwards: ${JSON.stringify(answered)}`,
        );
      }
    }
    throw new Error('No lesson of the next seven days was asked about');
  });
  await check('an announcement becomes the change it tells of', async () => {
    const group = `/groups/${tenth.id}/admin`;
    const suggested = (content) =>
      api(jonas, 'POST', `${group}/announcements/suggestions`, { content });

    const { scheduleChanges: found } = await suggested('Mathe fällt aus');
    const [{ lesson, change, date }] = found.lessons;
    expect(
      lesson.subjectName === 'math' &&
        change.cancelled &&
        date >= isoDate(new Date()),
      `Found: ${JSON.stringify(found)}`,
    );
    expect(found.replacesAnnouncement, 'The announcement is still published');

    const saved = await api(jonas, 'PUT', `${group}/schedule/subs`, change);
    try {
      const again = await suggested('Mathe fällt aus');
      const isSame = again.scheduleChanges?.lessons.some(
        (other) => other.lesson.id === lesson.id && other.date === date,
      );
      expect(!isSame, `Asked again: ${JSON.stringify(again)}`);
    } finally {
      await api(jonas, 'DELETE', `${group}/schedule/subs/${saved.id}`);
    }

    const nothing = await suggested('In welchem Raum treffen wir uns?');
    expect(!nothing.scheduleChanges, JSON.stringify(nothing));
  });
  await check('nobody is asked about homework for an exam', async () => {
    const tarek = await signIn('tarek');
    const group = `/groups/${tenth.id}`;
    const { lessons } = await api(tarek, 'GET', `${group}/schedule`);
    for (let ahead = 1; ahead <= 7; ahead++) {
      const day = new Date();
      day.setDate(day.getDate() + ahead);
      const date = isoDate(day);
      const weekday = day.getDay() || 7;
      for (const lesson of lessons.filter((other) => other.day === weekday)) {
        const homework = () =>
          api(
            tarek,
            'GET',
            `${group}/suggestions/lesson-homework?lessonId=${lesson.id}&date=${date}`,
          );
        const { question } = await homework();
        if (!question) continue;
        const add = (type) =>
          api(jonas, 'POST', `${group}/items`, {
            category: 'exam',
            type,
            title: `${type} test`,
            subject: {
              subjectId: question.subjectId,
              courseId: question.courseId,
            },
            dueDate: new Date(`${date}T00:00`).toISOString(),
            confirmDuplicate: true,
            confirmExamConflict: true,
          });
        const presentation = await add('presentation');
        const exam = await add('written_exam');
        try {
          const during = await homework();
          expect(!during.question, `Asked: ${JSON.stringify(during)}`);
          await api(jonas, 'DELETE', `${group}/items/${exam.id}`);
          expect((await homework()).question, 'A presentation is no exam');
        } finally {
          await request(
            config.appOrigin,
            'DELETE',
            `/api${group}/items/${exam.id}`,
            { cookie: jonas },
          );
          await api(jonas, 'DELETE', `${group}/items/${presentation.id}`);
        }
        return;
      }
    }
    throw new Error('No lesson of the next seven days was asked about');
  });
  await check('a day caught up on is asked about no more', async () => {
    const emily = await signIn('emily');
    const suggestions = `/groups/${tenth.id}/suggestions`;
    const { lessons } = await api(emily, 'GET', `/groups/${tenth.id}/schedule`);
    const days = Array.from({ length: 7 }, (_, ahead) => {
      const day = new Date();
      day.setDate(day.getDate() + ahead + 1);
      return { date: isoDate(day), weekday: day.getDay() || 7 };
    });
    for (const { date, weekday } of days) {
      for (const { id } of lessons.filter(({ day }) => day === weekday)) {
        const homework = () =>
          api(
            emily,
            'GET',
            `${suggestions}/lesson-homework?lessonId=${id}&date=${date}`,
          );
        const { question } = await homework();
        if (!question) continue;
        await api(emily, 'PUT', `${suggestions}/recap-days`, {
          days: [question.lessonDate],
        });
        const after = await homework();
        return expect(!after.question, `Asked: ${JSON.stringify(after)}`);
      }
    }
    throw new Error('No lesson of the next seven days was asked about');
  });
  await check('a recap knows which lessons gave homework', async () => {
    const ago = (count) => {
      const day = new Date();
      day.setDate(day.getDate() - count);
      return isoDate(day);
    };
    const given = await api(
      jonas,
      'GET',
      `/groups/${tenth.id}/suggestions/given-homework?from=${ago(28)}&to=${ago(7)}`,
    );
    expect(
      given.some(({ gaveHomework }) => gaveHomework) &&
        given.some(({ gaveHomework }) => !gaveHomework),
      `Known: ${JSON.stringify(given.slice(0, 5))}`,
    );
  });
  await check('an invite link has a preview, an unknown one none', async () => {
    const invites = await api(
      jonas,
      'GET',
      `/groups/${tenth.id}/admin/invites`,
    );
    const { token } = invites.find((invite) => invite.token);
    const preview = await fetch(
      `${config.appOrigin}/api/invites/${token}/link-preview`,
    );
    const tags = await preview.text();
    expect(preview.ok && tags.includes('content="10b ☠'), tags);
    const picture = /"og:image" content="([^"]+)"/.exec(tags)?.[1];
    expect(picture && (await fetch(picture)).ok, `No picture: ${tags}`);

    const unknown = await fetch(
      `${config.appOrigin}/api/invites/${'a'.repeat(12)}/link-preview`,
    );
    expect(unknown.status === 404, `Unknown link: ${unknown.status}`);
  });
  await check('whoever is shown a task can ask for an invite', async () => {
    const [ben, neu] = [await signIn('ben'), await signIn('neu')];
    const { items } = await api(ben, 'GET', `/groups/${tenth.id}/items`);
    const { id, title } = items[0];
    const [shareToken, token, secret] = ['share', 'request', 'secret'].map(
      (name) => linkToken('stack test', name, Date.now()),
    );
    const shares = `/groups/${tenth.id}/items/${id}/shares`;
    await api(ben, 'POST', shares, { token: shareToken });
    const shown = await api(null, 'GET', `/shares/${shareToken}`);
    expect(
      shown.content.title === title && !JSON.stringify(shown).includes(id),
      `Outside: ${JSON.stringify(shown)}`,
    );

    await api(null, 'POST', '/join-requests', {
      token,
      secret,
      shareToken,
      language: 'de',
    });
    await api(ben, 'POST', `/join-requests/${token}/allow`);
    await api(ben, 'DELETE', shares);
    const joined = await api(neu, 'POST', `/join-requests/${token}/accept`, {
      secret,
    });
    await api(neu, 'DELETE', `/groups/${tenth.id}/leave`);
    expect(joined.taskId === id, `Joined: ${JSON.stringify(joined)}`);
  });
  const expectLiveUpdate = async (cookie, topic, work) => {
    // It answers only once there is something to send.
    const opening = fetch(`${config.appOrigin}/api/events`, {
      headers: { cookie },
    });
    await sleep(500);
    await work();
    const stream = await opening;
    const reader = stream.body.pipeThrough(new TextDecoderStream()).getReader();
    let received = '';
    const until = Date.now() + 5_000;
    while (!received.includes(`"${topic}"`) && Date.now() < until) {
      const next = await Promise.race([reader.read(), sleep(5_000)]);
      received += next?.value ?? '';
    }
    await reader.cancel();
    expect(received.includes(`"${topic}"`), `Got: ${received}`);
  };
  /** For what someone must not hear of: `word` appears nowhere in their stream. */
  const expectSilence = async (cookie, word, work) => {
    const abort = new AbortController();
    let received = '';
    const listening = fetch(`${config.appOrigin}/api/events`, {
      headers: { cookie },
      signal: abort.signal,
    })
      .then(async ({ body }) => {
        for await (const chunk of body.pipeThrough(new TextDecoderStream())) {
          received += chunk;
        }
      })
      .catch(() => {});
    await sleep(500);
    await work();
    await sleep(1_500);
    abort.abort();
    await listening;
    expect(!received.includes(word), `Heard: ${received}`);
  };
  await check('a classmate’s task arrives as a live update', () =>
    expectLiveUpdate(jonas, 'tasks', async () => {
      await (
        await tools('POST', '/happen', {
          cookie: jonas,
          body: { what: 'task', groupId: tenth.id },
        })
      ).json();
    }),
  );
  await check('others see how many completed a task, live', async () => {
    const ben = await signIn('ben');
    const [{ items }, { itemIds }] = await Promise.all([
      api(ben, 'GET', `/groups/${tenth.id}/items`),
      api(ben, 'GET', '/user/checks'),
    ]);
    const { id } = items.find((item) => !itemIds.includes(item.id));
    const check = `/groups/${tenth.id}/items/${id}/check`;
    const othersFor = async (cookie) =>
      (await api(cookie, 'GET', `/groups/${tenth.id}/items/completions`))
        .byOthers[id] ?? 0;
    const before = { jonas: await othersFor(jonas), ben: await othersFor(ben) };
    try {
      await expectLiveUpdate(jonas, 'taskCompletions', () =>
        api(ben, 'POST', check),
      );
      expect((await othersFor(jonas)) === before.jonas + 1, 'Not counted');
      expect((await othersFor(ben)) === before.ben, 'Ben counts himself');
    } finally {
      await api(ben, 'DELETE', check);
    }
    expect((await othersFor(jonas)) === before.jonas, 'Still counted');
  });
  await check('nobody else learns of a private task', async () => {
    const items = `/groups/${tenth.id}/items`;
    const ben = await signIn('ben');
    // On a day of its own, so that no other exam is in the way.
    const day = new Date(Date.now() + (200 + Math.random() * 100) * 86_400_000);
    const secret = `Geheim ${Date.now()}`;
    const exam = (customName) => ({
      category: 'exam',
      type: 'written_exam',
      title: `${secret} ${customName}`,
      subject: { customName },
      dueDate: day.toISOString(),
    });
    const { id } = await api(jonas, 'POST', items, {
      ...exam('Geheimfach'),
      private: true,
    });
    const task = `${items}/${id}`;
    const answer = async (cookie, method, path, body) => {
      const response = await request(config.appOrigin, method, `/api${path}`, {
        cookie,
        body,
      });
      const text = await response.text();
      return { status: response.status, ...(text && JSON.parse(text)) };
    };
    const listsOf = async (cookie) =>
      JSON.stringify(
        await Promise.all([
          api(cookie, 'GET', items),
          api(cookie, 'GET', `${items}?archived=true`),
          api(cookie, 'GET', `${items}/completions`),
        ]),
      );
    try {
      await api(jonas, 'POST', `${task}/check`);
      expect((await api(jonas, 'GET', task)).private, 'Not private');
      expect((await listsOf(jonas)).includes(secret), 'Gone from its author');
      for (const [name, cookie] of Object.entries({ ben, admin })) {
        const seen = await listsOf(cookie);
        expect(!seen.includes(secret) && !seen.includes(id), `${name} sees it`);
      }

      const token = linkToken('stack test', 'private', Date.now());
      const attempts = [
        [admin, 'GET', task],
        [admin, 'DELETE', task],
        [admin, 'PATCH', task, { title: 'Gelesen' }],
        [admin, 'PATCH', `${task}/note`, { editorNote: 'Gelesen' }],
        [ben, 'POST', `${task}/check`],
        [ben, 'POST', `${task}/pin`],
        [ben, 'POST', `${items}/reports`, { itemId: id }],
        // Its author can't show it to anyone outside either.
        [jonas, 'POST', `${task}/shares`, { token }],
      ];
      for (const [cookie, ...attempt] of attempts) {
        const { status } = await answer(cookie, ...attempt);
        expect(status === 404, `${attempt.slice(0, 2).join(' ')}: ${status}`);
      }

      await expectSilence(ben, '"tasks"', () =>
        api(jonas, 'PATCH', task, { description: 'Kapitel 3' }),
      );

      // Neither a duplicate of it nor one exam too many on its day.
      for (const subject of ['Geheimfach', 'Erdkunde']) {
        const added = await answer(ben, 'POST', items, exam(subject));
        expect(added.status === 201, `${subject}: ${JSON.stringify(added)}`);
        await api(ben, 'DELETE', `${items}/${added.id}`);
      }
    } finally {
      await api(jonas, 'DELETE', task);
    }
  });
  await check('a private task is shared and taken back', async () => {
    const items = `/groups/${tenth.id}/items`;
    const ben = await signIn('ben');
    const body = {
      category: 'assignment',
      title: 'Erst für mich',
      subject: { customName: `Fach ${Date.now()}` },
      dueDate: new Date(Date.now() + 3 * 86_400_000).toISOString(),
    };
    const add = (cookie, more) =>
      api(cookie, 'POST', items, { ...body, ...more });
    const save = async (id, change) => {
      const response = await request(
        config.appOrigin,
        'PATCH',
        `/api${items}/${id}`,
        { cookie: jonas, body: change },
      );
      return response.ok ? 'saved' : (await response.json()).code;
    };
    const benSees = async (id) =>
      (await api(ben, 'GET', items)).items.find((item) => item.id === id);

    const { id } = await add(jonas, { private: true });
    const other = await add(ben);
    try {
      await api(jonas, 'POST', `${items}/${id}/check`);
      await sleep(1_100);
      const before = await api(jonas, 'GET', `${items}/${id}`);

      const refused = await save(id, { private: false });
      expect(refused === 'DUPLICATE_ITEM', `A duplicate: ${refused}`);
      await expectLiveUpdate(ben, 'tasks', async () => {
        const shared = await save(id, {
          private: false,
          confirmDuplicate: true,
        });
        expect(shared === 'saved', `Sharing: ${shared}`);
      });
      const shared = await benSees(id);
      expect(
        shared &&
          !shared.private &&
          shared.editors.length === 0 &&
          shared.createdAt > before.createdAt,
        `Shared: ${JSON.stringify(shared)}`,
      );
      const { byOthers } = await api(ben, 'GET', `${items}/completions`);
      expect(byOthers[id] === 1, 'Its author’s check does not count');

      const token = linkToken('stack test', 'taken back', Date.now());
      await api(jonas, 'POST', `${items}/${id}/shares`, { token });
      expect((await save(id, { private: true })) === 'saved', 'Kept');
      expect(!(await benSees(id)), 'Ben still sees it');
      const link = await request(
        config.appOrigin,
        'GET',
        `/api/shares/${token}`,
      );
      expect(link.status === 404, `Its link: ${link.status}`);

      // What someone else added to stays with the group.
      await save(id, { private: false, confirmDuplicate: true });
      await api(jonas, 'PATCH', `${items}/${id}/note`, {
        editorNote: 'Nur a)',
      });
      expect((await save(id, { private: true })) !== 'saved', 'Hid a remark');
      const benTask = `/api${items}/${other.id}`;
      const taken = await request(config.appOrigin, 'PATCH', benTask, {
        cookie: jonas,
        body: { private: true },
      });
      expect(taken.status === 403, `Hid Ben’s task: ${taken.status}`);
    } finally {
      for (const each of [id, other.id]) {
        await api(jonas, 'DELETE', `${items}/${each}`);
      }
    }
  });
  await check('a very small group isn’t told who completed what', async () => {
    const { id } = await api(jonas, 'POST', '/groups', {
      groupName: 'zu klein test',
      groupType: 'regular',
    });
    try {
      const { byOthers } = await api(
        jonas,
        'GET',
        `/groups/${id}/items/completions`,
      );
      expect(byOthers === null, `Told: ${JSON.stringify(byOthers)}`);
    } finally {
      await api(jonas, 'DELETE', `/groups/${id}`);
    }
  });
  await check(
    'signing out elsewhere ends the web session (through Redis)',
    async () => {
      const cookie = await signIn('ben');
      const ended = await tools('POST', '/end-session', { cookie });
      expect(ended.ok, await ended.text());
      // The authorization server hands its events on every five seconds.
      for (let attempt = 0; attempt < 120; attempt++) {
        const response = await tools('GET', '/state', { cookie });
        if (!(await response.json()).user) return;
        await sleep(100);
      }
      throw new Error('The session is still open');
    },
  );
  await check('an email lands in the mailbox with its code', async () => {
    const response = await request(config.authOrigin, 'POST', '/auth/forgot', {
      body: { email: 'ben@olauda.test' },
    });
    expect(response.ok, `${response.status} ${await response.text()}`);
    await sleep(500);
    const { mails } = await (await tools('GET', '/state')).json();
    expect(
      mails[0]?.to === 'ben@olauda.test' && mails[0].code,
      'No email with a code',
    );
  });

  await check('signing in with password and authenticator app', async () => {
    const login = (key, password) =>
      request(config.authOrigin, 'POST', '/auth/login', {
        body: { email: `${key}@olauda.test`, password },
      });
    expect((await login('jonas', PASSWORD)).ok, 'The password is refused');
    expect(!(await login('jonas', 'wrong')).ok, 'A wrong password works');
    const banned = await (await login('gebannt', PASSWORD)).json();
    expect(banned.code === 'ACCOUNT_SUSPENDED', JSON.stringify(banned));
    const pending = await login('tarek', PASSWORD);
    const verified = await request(
      config.authOrigin,
      'POST',
      '/auth/mfa/verify',
      {
        cookie: cookies(pending),
        body: { code: authenticatorCode() },
      },
    );
    expect(verified.ok, `Second factor: ${await verified.text()}`);
  });

  for (const way of ['web', 'native']) {
    await check(`a sent settings link adds nothing (${way})`, async () => {
      const owner = await signIn('jonas');
      const ask =
        way === 'web'
          ? {
              origin: config.appOrigin,
              prefix: '/api',
              headers: { cookie: owner, origin: config.appOrigin },
              returnUrl: `${config.appOrigin}/`,
            }
          : {
              origin: config.apiOrigin,
              prefix: '',
              headers: { authorization: `Bearer ${await signInToApp(owner)}` },
              returnUrl: `${config.appOrigin}/app/callback`,
            };
      const settings = async (method, path, body) => {
        const response = await fetch(`${ask.origin}${ask.prefix}${path}`, {
          method,
          headers: {
            ...ask.headers,
            ...(body && { 'content-type': 'application/json' }),
          },
          body: body && JSON.stringify(body),
        });
        const text = await response.text();
        expect(response.ok, `${method} ${path}: ${response.status} ${text}`);
        return text ? JSON.parse(text) : null;
      };
      /** Opens the page of an action in the browser with these cookies. */
      const open = async (action, browser) => {
        const { url } = await settings('POST', '/auth/account-actions', {
          action,
          returnUrl: ask.returnUrl,
        });
        const opened = await fetch(url, {
          redirect: 'manual',
          headers: browser ? { cookie: browser } : {},
        });
        const cookie = cookies(opened);
        expect(cookie, `${action}: ${opened.headers.get('location')}`);
        const step = async (method, path, body) => {
          const answer = await request(
            config.authOrigin,
            method,
            `/auth/account-action${path}`,
            { cookie, body },
          );
          if (answer.status !== 429) return answer;
          await sleep(2000);
          return step(method, path, body);
        };
        const { confirmationDue } = await (await step('GET', '/state')).json();
        return { cookie, step, confirmationDue };
      };
      const first = {
        google: ['GET', '/google/link'],
        apple: ['GET', '/apple/link'],
        passkey: ['POST', '/passkey/start'],
        email: ['POST', '/email/code', { email: 'neu@olauda.test' }],
        'two-factor': ['POST', '/two-factor/setup'],
        'recovery-codes': ['POST', '/recovery-codes'],
      };
      const refused = async (response) =>
        response.status === 403 &&
        (await response.json()).code === 'REAUTH_REQUIRED';
      const confirm = (page, password) =>
        page.step('POST', '/confirm/password', { password });
      const addPasskey = async ({ step }) => {
        const started = await step('POST', '/passkey/start');
        expect(started.ok, `Passkey: ${await started.clone().text()}`);
        const { options } = await started.json();
        const added = await step('POST', '/passkey/finish', {
          name: 'Test',
          credential: newPasskey(options, config.authOrigin),
        });
        const passkey = await added.json();
        expect(added.status === 201, `Passkey: ${JSON.stringify(passkey)}`);
        await settings('DELETE', `/passkeys/${passkey.id}`);
      };

      // The owner has just signed in; the classmate's browser knows nobody.
      for (const [action, start] of Object.entries(first)) {
        const sent = await open(action, null);
        expect(sent.confirmationDue, `${action}: nothing to confirm`);
        expect(await refused(await sent.step(...start)), `${action} started`);
      }
      const sent = await open('passkey', null);
      const finish = await sent.step('POST', '/passkey/finish', {
        name: 'Test',
        credential: newPasskey(
          { challenge: 'AAAA', rp: { id: 'localhost' } },
          config.authOrigin,
        ),
      });
      expect(await refused(finish), 'A passkey was added');
      expect(!(await confirm(sent, 'wrong')).ok, 'Any password confirms');
      expect(
        await refused(await sent.step('POST', '/passkey/start')),
        'A wrong password opened the action',
      );
      const classmate = await open('google', await signIn('ben'));
      expect(
        await refused(await classmate.step('GET', '/google/link')),
        'Anyone who is signed in counts as the owner',
      );

      // The browser the session was signed in with needs nothing more.
      for (const action of ['google', 'apple']) {
        const own = await open(action, owner);
        expect(!own.confirmationDue, `${action}: has to be confirmed again`);
        // Without its keys, the server fails only after letting it through.
        const left = await own.step('GET', `/${action}/link`);
        expect([307, 500].includes(left.status), `${action}: ${left.status}`);
      }
      await addPasskey(await open('passkey', owner));

      // Any other browser of theirs does once they confirmed there, and it
      // stays so for the next action.
      const other = await open('passkey', null);
      expect((await confirm(other, PASSWORD)).ok, 'The password is refused');
      await addPasskey(other);
      const left = await other.step('POST', '/exit', { outcome: 'done' });
      const { returnUrl } = await left.json();
      expect(
        returnUrl === `${ask.returnUrl}?accountAction=passkey&outcome=done`,
        `Back to ${returnUrl}`,
      );
      const ended = await other.step('POST', '/passkey/start');
      expect(!ended.ok, 'An ended action goes on');
      const next = await open('google', other.cookie);
      expect(!next.confirmationDue, 'The next action asks again');
    });
  }
  await check('a sign-up code gives out after five wrong guesses', async () => {
    const email = `${randomBytes(6).toString('hex')}@olauda.test`;
    const signUp = await request(config.authOrigin, 'POST', '/auth/register', {
      body: { email, password: PASSWORD, acceptedTerms: true },
    });
    expect(signUp.ok, `${signUp.status} ${await signUp.text()}`);
    await sleep(500);
    const { mails } = await (await tools('GET', '/state')).json();
    const sent = mails.find(({ to }) => to === email)?.code;
    expect(sent, 'No email with a code');

    const guess = async (code) => {
      const answer = await request(config.authOrigin, 'POST', '/auth/verify', {
        body: { email, password: PASSWORD, code },
      });
      return answer.ok ? 'signed in' : (await answer.json()).code;
    };
    const wrong = sent === '000000' ? '000001' : '000000';
    for (let attempt = 1; attempt <= 5; attempt++) {
      const answer = await guess(wrong);
      expect(answer === undefined, `Guess ${attempt}: ${answer}`);
    }
    const answer = await guess(sent);
    expect(answer === 'EMAIL_CODE_EXHAUSTED', `Afterwards: ${answer}`);
  });
  await check('the owner of a group can’t delete their account', async () => {
    const response = await request(config.appOrigin, 'DELETE', '/api/auth/me', {
      cookie: jonas,
    });
    const { code } = await response.json();
    expect(code === 'OWNS_GROUP', `${response.status} ${code}`);
  });

  const standing = async (change) => {
    const response = await tools('POST', '/standing', {
      cookie: jonas,
      body: { groupId: tenth.id, ...change },
    });
    const changed = await response.json();
    expect(response.ok, changed.error);
    return changed.groups.find(({ id }) => id === tenth.id);
  };
  await check('changing role, mute and superadmin takes effect', async () => {
    try {
      for (const role of ['admin', 'moderator', 'user']) {
        expect((await standing({ role })).role === role, `Not ${role}`);
        await api(jonas, 'GET', `/groups/${tenth.id}`);
      }
      await standing({ muted: true });
      const group = await api(jonas, 'GET', `/groups/${tenth.id}`);
      expect(group.muted, 'Not muted');
      await standing({ superadmin: true });
      await api(jonas, 'GET', '/admin/background-jobs');
    } finally {
      await standing({ superadmin: false, muted: false });
      await standing({ role: 'owner' });
    }
  });
  await check('widgets of a closed app show a cancelled lesson', async () => {
    const authorization = `Bearer ${await signInToApp(jonas)}`;
    const token = randomBytes(32).toString('base64url');
    const registered = await fetch(`${config.apiOrigin}/user/widgets`, {
      method: 'PUT',
      headers: { authorization, 'content-type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    expect(registered.status === 204, await registered.text());

    const widget = (kind, by = token) =>
      fetch(
        `${config.apiOrigin}/widgets/${kind}?groupId=${tenth.id}&language=de`,
        { headers: { authorization: `Bearer ${by}` } },
      );
    const shown = async (kind) => {
      const response = await widget(kind);
      expect(response.ok, `${kind}: ${response.status}`);
      return (await response.json()).entries;
    };
    for (const kind of ['holidays', 'tasks'])
      expect((await shown(kind)).length > 1, `Nothing for ${kind}`);
    const lessons = async () =>
      new Set(
        (await shown('schedule')).flatMap(({ rows = [] }) =>
          rows.map(({ path }) => path),
        ),
      );
    const before = await lessons();
    const [path] = before;
    expect(path, 'No lessons on the widget');
    const [date, lessonId] = path.split('/').slice(-2);
    const monday = new Date(`${date}T12:00`);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    const group = `/groups/${tenth.id}`;
    const { id } = await api(jonas, 'PUT', `${group}/admin/schedule/subs`, {
      lessonId,
      weekStart: isoDate(monday),
      cancelled: true,
    });
    try {
      const after = await lessons();
      expect(
        !after.has(path) && after.size === before.size - 1,
        'The cancelled lesson still shows',
      );
    } finally {
      await api(jonas, 'DELETE', `${group}/admin/schedule/subs/${id}`);
    }

    // The token opens nothing else, and no other one opens a widget.
    const account = await fetch(`${config.apiOrigin}${group}/items`, {
      headers: { authorization: `Bearer ${token}` },
    });
    const stranger = await widget(
      'tasks',
      randomBytes(32).toString('base64url'),
    );
    expect(
      account.status === 401 && stranger.status === 401,
      `Got ${account.status} and ${stranger.status}`,
    );
  });
  for (const { id, label } of state.happenings) {
    await check(`a classmate ${label}`, async () => {
      const response = await tools('POST', '/happen', {
        cookie: jonas,
        body: { what: id, groupId: tenth.id },
      });
      expect(response.ok, await response.text());
    });
  }

  const upload = async (path, bytes, name, fields = {}) => {
    const form = new FormData();
    form.append('file', new File([bytes], name));
    for (const [field, value] of Object.entries(fields))
      form.append(field, value);
    const response = await fetch(`${config.appOrigin}/api${path}`, {
      method: 'POST',
      headers: { cookie: jonas, origin: config.appOrigin },
      body: form,
    });
    const text = await response.text();
    return { ok: response.ok, body: text ? JSON.parse(text) : null, text };
  };
  await check('uploading a photo and a Word document', async () => {
    for (const [bytes, name] of [
      [png(), 'tafel.png'],
      [document(), 'referat.docx'],
    ]) {
      const { ok, body, text } = await upload(
        `/groups/${tenth.id}/items/uploads`,
        bytes,
        name,
      );
      expect(ok, `${name}: ${text}`);
      const url = JSON.stringify(body).match(/http:[^"]+/)?.[0];
      expect(url && (await fetch(url)).ok, `${name} does not load: ${text}`);
    }
  });
  await check('drafting a task from a photo', async () => {
    const { ok, body, text } = await upload(
      `/groups/${tenth.id}/uploads/draft`,
      png(),
      'ab.png',
      {
        today: new Date().toISOString().slice(0, 10),
        kind: 'assignment',
      },
    );
    expect(ok && body.draft?.title, text);
  });
  for (const groupType of ['regular', 'abitur']) {
    await check(
      `reading a timetable photo into a new ${groupType} group`,
      async () => {
        const { id } = await api(jonas, 'POST', '/groups', {
          groupName: 'stundenplan test',
          groupType,
          daltonEnabled: groupType === 'abitur',
        });
        try {
          const { ok, body, text } = await upload(
            `/groups/${id}/admin/schedule/import-image`,
            png(),
            'plan.png',
          );
          expect(ok, text);
          expect(
            body.lessons.length > 30 && body.skippedLessons === 0,
            text.slice(0, 300),
          );
          await api(jonas, 'PUT', `/groups/${id}/admin/schedule`, {
            lessons: body.lessons,
            scheduleConfig: body.scheduleConfig,
          });
        } finally {
          await api(jonas, 'DELETE', `/groups/${id}`);
        }
      },
    );
  }
  await check('solving a task streams an answer', async () => {
    const { items } = await api(jonas, 'GET', `/groups/${tenth.id}/items`);
    const item = items.find(
      ({ canGenerateSolution, solution }) => canGenerateSolution && !solution,
    );
    expect(item, 'No task to solve');
    const response = await request(
      config.appOrigin,
      'POST',
      `/api/groups/${tenth.id}/items/${item.id}/solution`,
      { cookie: jonas },
    );
    const text = await response.text();
    expect(response.ok && text.includes('Nullstellen'), text.slice(0, 300));
  });

  const group = `/groups/${tenth.id}`;
  const uploadPhoto = async (name) => {
    const { ok, body, text } = await upload(
      `${group}/items/uploads`,
      png(),
      name,
    );
    expect(ok, text);
    return body.id;
  };
  const inThreeDays = () => {
    const day = new Date();
    day.setDate(day.getDate() + 3);
    day.setHours(0, 0, 0, 0);
    return day.toISOString();
  };
  await check('a solution goes once its task asks something else', async () => {
    const { id } = await api(jonas, 'POST', `${group}/items`, {
      category: 'assignment',
      title: 'Lösung test',
      subject: { customName: 'Test' },
      description: 'Bestimme den Scheitelpunkt von f(x) = x² - 6x + 5.',
      dueDate: inThreeDays(),
      attachmentIds: [await uploadPhoto('ab.png')],
      confirmDuplicate: true,
    });
    const task = `${group}/items/${id}`;
    const read = () => api(jonas, 'GET', task);
    const solve = async () => {
      const response = await request(
        config.appOrigin,
        'POST',
        `/api${task}/solution`,
        { cookie: jonas },
      );
      return response.text();
    };
    try {
      for (let attempt = 0; !(await read()).canGenerateSolution; attempt++) {
        expect(attempt < 50, 'It never became solvable');
        await sleep(200);
      }
      await solve();
      expect((await read()).solution, 'Nothing was saved');

      const { title, description } = await read();
      await api(jonas, 'PATCH', task, {
        title,
        description,
        dueDate: new Date(Date.parse(inThreeDays()) + 86_400_000).toISOString(),
      });
      expect((await read()).solution, 'Gone after only the day changed');

      const [file] = (await read()).attachments;
      const changes = {
        description: () =>
          api(jonas, 'PATCH', task, {
            description: 'Bestimme die Nullstellen.',
          }),
        remark: () =>
          api(jonas, 'PATCH', `${task}/note`, { editorNote: 'Nur a) und b)' }),
        'added file': async () =>
          api(jonas, 'POST', `${task}/attachments`, {
            assetId: await uploadPhoto('ab 2.png'),
          }),
        'removed file': () =>
          api(jonas, 'DELETE', `${task}/attachments/${file.id}`),
      };
      for (const [change, make] of Object.entries(changes)) {
        await solve();
        expect((await read()).solution, `Not solved before: ${change}`);
        await make();
        expect(!(await read()).solution, `Still there after: ${change}`);
      }

      // Nor is one kept that was being written while the task changed.
      const written = solve();
      await sleep(400);
      await api(jonas, 'PATCH', task, { title: 'Lösung test 2' });
      expect((await written).includes('"type":"error"'), 'No error');
      expect(!(await read()).solution, 'An outdated one was saved');
    } finally {
      await api(jonas, 'DELETE', task);
    }
  });
  await check('what someone saved meanwhile is not replaced', async () => {
    const save = async (method, path, body) => {
      const response = await request(config.appOrigin, method, `/api${path}`, {
        cookie: jonas,
        body,
      });
      const text = await response.text();
      return { ok: response.ok, ...(text && JSON.parse(text)) };
    };
    const { id } = await api(jonas, 'POST', `${group}/items`, {
      category: 'assignment',
      title: 'Fassung 1',
      subject: { customName: 'Test' },
      dueDate: inThreeDays(),
      confirmDuplicate: true,
    });
    const task = `${group}/items/${id}`;
    try {
      const { revision } = await api(jonas, 'GET', task);
      await api(jonas, 'PATCH', task, { title: 'Fassung 2', revision });
      const late = { title: 'Fassung 3', revision };
      const { code, current } = await save('PATCH', task, late);
      expect(
        code === 'EDIT_CONFLICT' && current.title === 'Fassung 2',
        `Task: ${code} ${JSON.stringify(current)}`,
      );
      const agreed = { ...late, revision: current.revision };
      expect((await save('PATCH', task, agreed)).ok, 'Refused once agreed to');
      // As the native apps that predate revisions save it.
      const old = { title: 'Fassung 4' };
      expect((await save('PATCH', task, old)).ok, 'Refused without one');

      await api(jonas, 'PATCH', `${task}/note`, { editorNote: 'Nur a)' });
      const remark = { editorNote: 'Nur b)', replaces: '' };
      const second = await save('PATCH', `${task}/note`, remark);
      expect(
        second.code === 'EDIT_CONFLICT' &&
          second.current.editorNote === 'Nur a)',
        `Remark: ${JSON.stringify(second)}`,
      );
    } finally {
      await api(jonas, 'DELETE', task);
    }

    const path = `${group}/admin/schedule`;
    const {
      lessons: [first, ...others],
    } = await api(jonas, 'GET', path);
    const { revision } = await api(jonas, 'GET', `${path}/timetables`);
    const { scheduleConfig } = await api(jonas, 'GET', group);
    const inRoom = (room) => ({
      lessons: [{ ...first, room }, ...others],
      scheduleConfig,
      revision,
    });
    await api(jonas, 'PUT', path, inRoom('Neubau 2'));
    const { code } = await save('PUT', path, inRoom('Neubau 3'));
    expect(code === 'EDIT_CONFLICT', `Schedule: ${code}`);
  });
  await check('a note keeps no topic and is searched whole', async () => {
    const { id } = await api(jonas, 'POST', `${group}/notes`, {
      title: 'Notiz test',
      subject: { customName: 'Test' },
      content: `${'Anfang '.repeat(50)}Ende`,
      // As the apps still send it that were built when notes had one.
      topic: 'Analysis',
    });
    const note = `${group}/notes/${id}`;
    const excerptOf = async (query) =>
      (await api(jonas, 'GET', `${group}/notes${query}`)).notes.find(
        (listed) => listed.id === id,
      ).excerpt;
    try {
      await api(jonas, 'PATCH', note, { title: 'Notiz test 2', topic: '' });
      const { title, topic } = await api(jonas, 'GET', note);
      expect(title === 'Notiz test 2' && topic === undefined, 'It has a topic');
      expect(!(await excerptOf('')).includes('Ende'), 'Lists have all of it');
      expect(
        (await excerptOf('?fullText=true')).endsWith('Ende'),
        'The search misses its end',
      );
    } finally {
      await api(jonas, 'DELETE', note);
    }
  });
  await check('a note is about the first lesson after a summer', async () => {
    const { lessons } = await api(jonas, 'GET', `${group}/schedule`);
    const lesson = lessons.find(({ subjectId }) => subjectId);
    const day = new Date();
    do day.setDate(day.getDate() + 1);
    while ((day.getDay() || 7) !== lesson.day);
    day.setDate(day.getDate() + 13 * 7);
    const { id } = await api(jonas, 'POST', `${group}/notes`, {
      title: 'Notiz nach den Ferien',
      subject: { subjectId: lesson.subjectId, courseId: lesson.courseId },
      lesson: { lessonId: lesson.id, date: isoDate(day) },
    });
    const { lessonDate } = await api(jonas, 'GET', `${group}/notes/${id}`);
    await api(jonas, 'DELETE', `${group}/notes/${id}`);
    expect(lessonDate === isoDate(day), `It is about ${lessonDate}`);
  });
  for (const [kind, holder] of [
    ['task', { path: 'items', key: 'itemId' }],
    ['note', { path: 'notes', key: 'noteId' }],
  ]) {
    await check(
      `a file of a ${kind} is reported without the rest`,
      async () => {
        const title = `Meldung test ${kind}`;
        const { id } = await api(jonas, 'POST', `${group}/${holder.path}`, {
          title,
          subject: { customName: 'Test' },
          attachmentIds: [
            await uploadPhoto('tafel 1.png'),
            await uploadPhoto('tafel 2.png'),
          ],
          ...(kind === 'task' && {
            category: 'assignment',
            dueDate: inThreeDays(),
            confirmDuplicate: true,
          }),
        });
        const content = `${group}/${holder.path}/${id}`;
        try {
          const [reported, other] = (await api(jonas, 'GET', content))
            .attachments;
          const ben = await signIn('ben');
          const report = (attachmentId) =>
            request(
              config.appOrigin,
              'POST',
              `/api${group}/${holder.path}/reports`,
              {
                cookie: ben,
                body: {
                  [holder.key]: id,
                  attachmentId,
                  category: 'personal_info',
                  reason: 'man sieht mich',
                },
              },
            );
          const missing = await report(id);
          expect(missing.status === 404, `Unknown file: ${missing.status}`);
          // Twice about the same file is still one report.
          expect((await report(reported.id)).ok, 'The report is refused');
          expect((await report(reported.id)).ok, 'The second is refused');

          const { items } = await api(
            admin,
            'GET',
            '/admin/reports?status=open&source=member',
          );
          const filed = items.filter(({ itemTitle }) => itemTitle === title);
          expect(
            filed.length === 1 &&
              filed[0].reportType === 'media' &&
              filed[0].itemAttachments.length === 1 &&
              filed[0].itemAttachments[0].url === reported.url,
            `Filed: ${JSON.stringify(filed)}`,
          );

          await api(admin, 'POST', `/admin/reports/${filed[0].id}/decision`, {
            action: 'deleteContent',
          });
          const { attachments } = await api(jonas, 'GET', content);
          expect(
            attachments.length === 1 && attachments[0].id === other.id,
            `Left: ${JSON.stringify(attachments)}`,
          );
        } finally {
          await api(jonas, 'DELETE', content);
        }
      },
    );
  }

  const withMode = async (id, mode, work) => {
    const { mode: before } = (
      await (await tools('GET', '/state')).json()
    ).services.find((service) => service.id === id);
    const set = async (value) => {
      const response = await tools('POST', '/services', {
        body: { id, mode: value },
      });
      expect(response.ok, await response.text());
    };
    await set(mode);
    try {
      await work();
    } finally {
      await set(before);
    }
  };
  const errorOf = async (cookie, path) =>
    (
      await (
        await request(config.appOrigin, 'GET', `/api${path}`, { cookie })
      ).json()
    ).code;
  for (const [id, mode, path, code] of [
    [
      'hetzner',
      'down',
      '/admin/server-metrics?range=1h',
      'HETZNER_UNREACHABLE',
    ],
    [
      'hetzner',
      'token',
      '/admin/server-metrics?range=1h',
      'HETZNER_TOKEN_REJECTED',
    ],
    [
      'hetzner',
      'missing',
      '/admin/server-metrics?range=1h',
      'HETZNER_SERVER_NOT_FOUND',
    ],
    ['resend', 'down', '/admin/emails/quota', 'RESEND_UNREACHABLE'],
    ['resend', 'key', '/admin/emails/quota', 'RESEND_KEY_REJECTED'],
  ]) {
    await check(`${id} ${mode} shows as ${code}`, () =>
      withMode(id, mode, async () => {
        // Without Hetzner the rest of the server metrics still arrives.
        const found =
          id === 'hetzner'
            ? (await api(admin, 'GET', path)).loadError
            : await errorOf(admin, path);
        expect(found === code, `Got ${found}`);
      }),
    );
  }
  await check('the overview says what needs attention', async () => {
    const read = async () =>
      (await api(admin, 'GET', '/admin/attention')).map(
        ({ concern }) => concern,
      );
    const usual = await read();
    expect(
      usual.at(-1) === 'reports' && !usual.includes('serverLoad'),
      `Usually: ${usual}`,
    );
    await withMode('hetzner', 'token', async () => {
      const concerns = await read();
      expect(concerns.includes('serverLoad'), `Without Hetzner: ${concerns}`);
    });
  });
  await check('Gemini blocks an upload, Cloudinary refuses one', async () => {
    const path = `/groups/${tenth.id}/items/uploads`;
    await withMode('gemini', 'blocks', async () => {
      const { body } = await upload(path, png(), 'x.png');
      expect(body.code === 'MEDIA_BLOCKED', JSON.stringify(body));
    });
    await withMode('cloudinary', 'down', async () => {
      const { ok, body } = await upload(path, png(), 'x.png');
      expect(!ok, JSON.stringify(body));
    });
  });
  await check('holidays start and end at a click', async () => {
    const today = new Date().toLocaleDateString('sv-SE');
    const offToday = async () => {
      const holidays = await api(
        jonas,
        'GET',
        `/groups/${tenth.id}/schedule/holidays?year=${today.slice(0, 4)}`,
      );
      const list = holidays.holidays ?? holidays;
      return list.some(
        ({ startDate, endDate }) => startDate <= today && endDate >= today,
      );
    };
    expect(!(await offToday()), 'Holidays although school is on');
    await withMode('holidays', 'today', async () => {
      expect(await offToday(), 'No holidays');
    });
    expect(!(await offToday()), 'Still holidays');
  });

  console.log(
    failures.length ? `\n${failures.length} failed.` : '\nEverything works.',
  );
  return failures.length === 0;
}
