/* What superadmins look at: activity, security events, reports and the state
 * of the server over the past four weeks. */
import { createHash } from 'node:crypto';
import { totalmem } from 'node:os';
import { schoolLoad } from '../backend/outside/noise.mjs';
import { addressOf, deviceOf } from './accounts.mjs';
import { isoDay } from './calendar.mjs';
import { between, chance, id } from './random.mjs';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const KEPT_DAYS = 28;

const ago = (now, ms) => new Date(now.getTime() - ms);

/** A moment that day when people are likely to look at their phone. */
function moment(day, ...seed) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const time = new Date(day.getTime() + chance(...seed, attempt) * DAY_MS);
    if (chance(...seed, attempt, 'keep') < schoolLoad(time)) return time;
  }
  return new Date(day.getTime() + 17 * HOUR_MS);
}

export function addActivity(app, people, now) {
  // The log keeps four weeks; a cleanup job would count anything older as late.
  const kept = app
    .get('user_activity')
    .filter(({ created_at: at }) => at > ago(now, (KEPT_DAYS - 1) * DAY_MS));
  app.replace('user_activity', kept);
  const members = people.filter(({ active, isNew }) => active && !isNew);
  for (const person of members) {
    const eagerness = 0.25 + 0.7 * chance(person.key, 'eager');
    for (let back = 0; back < KEPT_DAYS; back++) {
      const day = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - back,
      );
      const weekend = [0, 6].includes(day.getDay());
      if (chance(person.key, back) > eagerness * (weekend ? 0.45 : 1)) continue;
      const visits = between(1, weekend ? 2 : 5, person.key, back, 'visits');
      for (let visit = 0; visit < visits; visit++) {
        const at = moment(day, person.key, back, visit);
        if (at > now || at < person.createdAt) continue;
        const { agent, device, browser, platform } = deviceOf(
          person.key,
          visit % 2,
        );
        app.add('user_activity', {
          user_id: person.id,
          type: 'page:load',
          meta: { userAgent: agent.slice(0, 100), device, browser, platform },
          created_at: at,
        });
      }
    }
  }
}

/** Ticks and pins already seeded, as the log has them. */
export function addMarkActivity(app, now) {
  for (const { item_id: itemId, user_id: userId, checked_at: at } of app.get(
    'keep_checked',
  )) {
    if (at < ago(now, KEPT_DAYS * DAY_MS)) continue;
    app.add('user_activity', {
      user_id: userId,
      type: 'item:check',
      meta: { itemId },
      created_at: at,
    });
  }
}

export function addSignIns(auth, people, now) {
  const event = (type, outcome, person, at, metadata, client = {}) =>
    auth.add('security_events', {
      event_type: type,
      outcome,
      user_id: person?.id ?? null,
      actor_id: outcome === 'success' ? (person?.id ?? null) : null,
      ip_address: client.ip ?? addressOf(person?.key, at.getTime()),
      user_agent: client.agent ?? deviceOf(person?.key, 0).agent,
      metadata,
      created_at: at,
    });

  for (const person of people) {
    const method = person.google
      ? 'google'
      : person.apple
        ? 'apple'
        : 'password';
    if (person.createdAt > ago(now, 89 * DAY_MS)) {
      event('account:created', 'success', person, person.createdAt, { method });
    }
    if (!person.active) continue;
    for (let i = 0; i < between(0, 4, person.key, 'sign-ins'); i++) {
      const at = ago(
        now,
        chance(person.key, i, 'sign-in') * KEPT_DAYS * DAY_MS,
      );
      if (at < person.createdAt) continue;
      if (method === 'password' && chance(person.key, i, 'typo') < 0.25) {
        event('auth:sign_in', 'failure', person, ago(at, MINUTE_MS), {
          reason: 'wrong_password',
        });
      }
      event('auth:sign_in', 'success', person, at, { method });
    }
  }

  // Someone tries leaked passwords from two places.
  const targets = people.slice(0, 9);
  const agent = 'python-requests/2.32.3';
  for (let i = 0; i < 64; i++) {
    const person = i % 5 === 0 ? null : targets[i % targets.length];
    event(
      'auth:sign_in',
      'failure',
      person,
      ago(now, 5 * HOUR_MS + i * 41_000),
      { reason: person ? 'wrong_password' : 'unknown_account' },
      { ip: `102.89.34.${i % 3 === 0 ? 12 : 77}`, agent },
    );
  }
  event(
    'auth:sign_in_locked',
    'failure',
    targets[3],
    ago(now, 5 * HOUR_MS),
    { consecutiveMisses: 10, lockedForSecs: 900 },
    { ip: '102.89.34.77', agent },
  );
  event(
    'auth:refresh_token_reused',
    'failure',
    targets[2],
    ago(now, 52 * HOUR_MS),
    { sessionId: id('session', targets[2].key, 9) },
  );
  const admin = people.find(({ key }) => key === 'admin');
  for (const { network, age, expiresIn } of BLOCKED_NETWORKS) {
    auth.add('network_blocks', {
      network,
      created_at: ago(now, age),
      ...(expiresIn && { expires_at: new Date(now.getTime() + expiresIn) }),
      created_by: admin.id,
    });
  }
}

const BLOCKED_NETWORKS = [
  { network: '102.89.34.0/24', age: 4 * HOUR_MS },
  { network: '45.155.204.12/32', age: 6 * DAY_MS, expiresIn: DAY_MS },
];

/**
 * A network still to decide on, which got into two accounts, one account it
 * locked and one with a passkey. Classmates, so that every persona still
 * signs in as usual.
 */
export function addSignInTroubles(auth, people, now) {
  const classmates = people.filter(
    (person) => !person.for && !person.google && !person.apple && person.active,
  );
  const [locked, passkey, ...tried] = classmates;
  const client = { ip: '80.152.33.21', agent: 'curl/8.11.0' };
  const attempt = (type, outcome, person, at, metadata) =>
    auth.add('security_events', {
      event_type: type,
      outcome,
      user_id: person.id,
      actor_id: outcome === 'success' ? person.id : null,
      ip_address: client.ip,
      user_agent: client.agent,
      metadata,
      created_at: at,
    });
  for (let i = 0; i < 18; i++) {
    const person = [locked, ...tried][i % 4];
    attempt(
      'auth:sign_in',
      'failure',
      person,
      ago(now, 2 * HOUR_MS + i * 37_000),
      {
        reason: 'wrong_password',
      },
    );
  }
  for (const person of tried.slice(0, 2)) {
    attempt('auth:sign_in', 'success', person, ago(now, 110 * MINUTE_MS), {
      method: 'password',
    });
  }
  attempt('auth:sign_in_locked', 'failure', locked, ago(now, 2 * HOUR_MS), {
    consecutiveMisses: 10,
    lockedForSecs: 43_200,
  });
  const account = auth.get('accounts').find(({ id: of }) => of === locked.id);
  account.password_failed_attempts = 10;
  account.password_locked_until = new Date(now.getTime() + 10 * HOUR_MS);

  // Listed like any other, though no browser holds its key.
  auth.add('passkeys', {
    user_id: passkey.id,
    credential_id: `\\x${createHash('sha256').update(passkey.key).digest('hex')}`,
    credential: {},
    name: 'iPhone',
    created_at: ago(now, 12 * DAY_MS),
    last_used_at: ago(now, 2 * DAY_MS),
  });
}

export function addAssistant(auth, person, now) {
  const client = 'agent-6f1c2a7e9b3d4c58';
  auth.add('agent_clients', {
    id: client,
    name: 'Claude',
    redirect_uris: ['https://claude.ai/api/mcp/auth_callback'],
    created_at: ago(now, 20 * DAY_MS),
  });
  auth.add('agent_grants', {
    user_id: person.id,
    client_id: client,
    may_write: true,
    granted_at: ago(now, 20 * DAY_MS),
    redirect_uri: 'https://claude.ai/api/mcp/auth_callback',
  });
  auth.add('refresh_tokens', {
    user_id: person.id,
    client_id: client,
    token_hash: createHash('sha256').update('seed/assistant').digest('hex'),
    family_id: id('session', person.key, 'assistant'),
    issued_at: ago(now, 2 * DAY_MS),
    authenticated_at: ago(now, 20 * DAY_MS),
    last_used_at: ago(now, 3 * HOUR_MS),
    expires_at: new Date(now.getTime() + 28 * DAY_MS),
  });
}

/** `group` is a GroupSeed; the reports are about what it already holds. */
export function addReports(app, group, people, admin, now) {
  const subjectName = (subjectId) =>
    app.get('subjects').find((subject) => subject.id === subjectId)?.name ?? '';
  const emailOf = (userId) =>
    people.find((person) => person.id === userId)?.email ?? null;
  const tasks = app.get('items').filter((item) => item.tenant_id === group.id);
  const notes = app.get('notes').filter((note) => note.tenant_id === group.id);
  const titled = (list, title) => list.find((entry) => entry.title === title);

  const snapshot = (entry, isNote) => ({
    itemId: entry.id,
    itemTitle: entry.title,
    itemCategory: isNote ? null : entry.category,
    itemType: isNote ? null : entry.type,
    itemSubject: entry.custom_subject ?? subjectName(entry.subject_id),
    itemCourse: null,
    itemDescription: isNote ? entry.content : entry.description,
    itemDueDate: isNote ? null : entry.due_date,
    itemEditorNote: '',
    itemTenantId: group.id,
    creatorEmail: emailOf(entry.created_by),
  });
  const report = (
    entry,
    {
      hoursAgo,
      reporter,
      category = null,
      reason = null,
      isNote = false,
      ...decision
    },
  ) =>
    app.add('reports', {
      report_type: isNote ? 'note' : 'task',
      reason,
      category,
      reporter_id: reporter.id,
      reporter_email: reporter.email,
      reported_at: ago(now, hoursAgo * HOUR_MS),
      created_at: ago(now, hoursAgo * HOUR_MS),
      details: snapshot(entry, isNote),
      author_id: entry.created_by,
      status: 'open',
      ...decision,
    });

  const members = group.members.map(({ user }) => user);
  const contested = titled(tasks, 'referate weimarer republik');
  // Three of them at once, each for a reason of their own.
  const complaints = [
    {
      hoursAgo: 5,
      category: 'bullying',
      reason: 'da steht „hat noch keine gruppe“ und alle lachen über ihn',
    },
    { hoursAgo: 4, category: 'offensive', reason: 'voll gemein geschrieben' },
    { hoursAgo: 2, category: 'personal_info', reason: 'da stehen namen drin' },
  ];
  const complainants = members
    .slice(7)
    .filter((member) => member.id !== contested.created_by);
  complaints.forEach((complaint, i) =>
    report(contested, { ...complaint, reporter: complainants[i] }),
  );

  /** Content that is gone, so only the report's snapshot tells of it. */
  const gone = (title, authorId) => ({
    id: id('deleted content', title),
    title,
    category: 'assignment',
    type: 'homework',
    custom_subject: 'Klasse',
    description: '',
    due_date: ago(now, 9 * DAY_MS),
    created_by: authorId,
  });
  const upheld = id('report', 'upheld');
  report(gone('wer ist der dümmste der 10b?', contested.created_by), {
    id: upheld,
    hoursAgo: 310,
    reporter: members[8],
    category: 'bullying',
    status: 'upheld',
    decided_at: ago(now, 290 * HOUR_MS),
    decided_by: admin.id,
  });
  // Its author deleted it before anyone decided.
  report(gone('lösungen mathearbeit (fotos)', members[12].id), {
    hoursAgo: 30,
    reporter: members[9],
    reason: 'das ist die arbeit von morgen',
  });
  report(
    titled(
      tasks,
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    ),
    {
      hoursAgo: 11,
      reporter: members[4],
      category: 'spam',
    },
  );
  report(titled(notes, 'taschenrechner tricks'), {
    hoursAgo: 40,
    reporter: members[1],
    reason: 'Anleitung zum Täuschen. Bitte entfernen.',
    isNote: true,
  });
  const dismissed = id('report', 'dismissed');
  report(tasks[3], {
    id: dismissed,
    hoursAgo: 300,
    reporter: members[9],
    category: 'offensive',
    reason: 'war aus versehen',
    status: 'dismissed',
    decided_at: ago(now, 280 * HOUR_MS),
    decided_by: admin.id,
  });

  const photos = app
    .get('assets')
    .filter(
      (asset) => asset.purpose === 'attachment' && asset.format === 'webp',
    );
  const [photo] = photos;
  const mediaReport = id('report', 'media');
  app.add('reports', {
    id: mediaReport,
    report_type: 'media',
    automatic: true,
    screening_score: 0.44,
    reporter_email: null,
    reported_at: ago(now, 19 * HOUR_MS),
    created_at: ago(now, 19 * HOUR_MS),
    author_id: photo.uploaded_by,
    details: {
      itemId: photo.id,
      itemTitle: photo.original_name,
      itemTenantId: group.id,
      creatorEmail: emailOf(photo.uploaded_by),
    },
  });
  app.add('report_attachments', {
    report_id: mediaReport,
    asset_id: photo.id,
    position: 0,
  });

  // A single photo, reported without the rest of its task.
  const attached = app
    .get('item_attachments')
    .find(
      ({ item_id: itemId, asset_id: assetId }) =>
        assetId !== photo.id &&
        photos.some(({ id: photoId }) => photoId === assetId) &&
        tasks.some(({ id: taskId }) => taskId === itemId),
    );
  const task = tasks.find(({ id: taskId }) => taskId === attached.item_id);
  const reporter = members
    .slice(5)
    .find(({ id: memberId }) => memberId !== attached.created_by);
  const fileReport = id('report', 'file');
  app.add('reports', {
    id: fileReport,
    report_type: 'media',
    category: 'personal_info',
    reason: 'man sieht mich im hintergrund',
    reporter_id: reporter.id,
    reporter_email: reporter.email,
    reported_at: ago(now, 8 * HOUR_MS),
    created_at: ago(now, 8 * HOUR_MS),
    author_id: attached.created_by,
    details: {
      itemId: attached.asset_id,
      itemTitle: task.title,
      itemSubject: task.custom_subject ?? subjectName(task.subject_id),
      itemTenantId: group.id,
      creatorEmail: emailOf(attached.created_by),
    },
  });
  app.add('report_attachments', {
    report_id: fileReport,
    asset_id: attached.asset_id,
    position: 0,
  });

  const decision = (reportId) => {
    const row = app.get('reports').find((entry) => entry.id === reportId);
    return {
      at: row.decided_at,
      authorId: row.author_id,
      metadata: {
        reportIds: [reportId],
        type: row.report_type,
        contentId: row.details.itemId,
      },
    };
  };
  return { dismissed: decision(dismissed), upheld: decision(upheld) };
}

/** What superadmins did over the past three weeks, as the servers log it. */
export function addAdminLog(
  app,
  { admin, banned, signedOut, bannedGroup, dismissed, upheld, now },
) {
  const log = (type, at, { userId, groupId, metadata } = {}) =>
    app.add('security_events', {
      event_type: type,
      outcome: 'success',
      user_id: userId ?? null,
      actor_id: admin.id,
      tenant_id: groupId ?? null,
      ip_address: '91.12.44.17',
      user_agent: deviceOf(admin.key, 0).agent,
      metadata: metadata ?? {},
      created_at: at,
    });
  const [bannedAt] = app
    .get('banned_users')
    .filter((row) => row.user_id === banned.id)
    .map((row) => row.banned_at);
  log('admin:user_banned', bannedAt, { userId: banned.id });
  const group = app.get('groups').find((row) => row.id === bannedGroup.id);
  log('admin:group_banned', group.banned_at, {
    groupId: group.id,
    metadata: { groupName: group.name },
  });
  for (const { network, age, expiresIn } of BLOCKED_NETWORKS) {
    log('admin:network_blocked', ago(now, age), {
      metadata: {
        network,
        expiresAt: expiresIn ? new Date(now.getTime() + expiresIn) : null,
      },
    });
  }
  const announcement = app.get('system_announcements')[0];
  log('admin:announcement_created', announcement.starts_at, {
    metadata: { announcementId: announcement.id },
  });
  log('admin:access_controls_changed', ago(now, 15 * DAY_MS), {
    metadata: { registrationPaused: true },
  });
  log('admin:access_controls_changed', ago(now, 15 * DAY_MS - HOUR_MS), {
    metadata: { registrationPaused: false },
  });
  log('admin:report_dismissed', dismissed.at, { metadata: dismissed.metadata });
  log('admin:content_deleted', upheld.at, {
    userId: upheld.authorId,
    metadata: upheld.metadata,
  });
  log('admin:device_signed_out', ago(now, 4 * DAY_MS), {
    userId: signedOut.id,
    metadata: { sessionId: id('session', signedOut.key, 1) },
  });
}

export function addAnnouncements(app, people, admin, now) {
  const add = (content, startsIn, endsIn, important = false) =>
    app.add('system_announcements', {
      id: id('system announcement', content),
      content,
      important,
      starts_at: new Date(now.getTime() + startsIn * HOUR_MS),
      ends_at: endsIn && new Date(now.getTime() + endsIn * HOUR_MS),
      created_by: admin.id,
      push_pending: false,
    });
  const current = add(
    'Notizen gibt es jetzt auch in der App für Android.',
    -30,
    24 * 9,
  );
  // Unread for Ben, as the announcements of his group.
  for (const person of people) {
    if (person.key === 'ben') continue;
    app.add('system_announcement_reads', {
      user_id: person.id,
      announcement_id: current.id,
    });
  }
  add(
    'Am Sonntag zwischen 3 und 4 Uhr ist Olauda wegen einer Wartung kurz nicht erreichbar.',
    20,
    60,
    true,
  );
}

/** Memory, table sizes and backups: what only a server running for weeks has. */
export function addServerHistory({ app, auth, now }) {
  // What the API measures here as well, so the chart keeps its scale.
  const total = totalmem();
  // As dense as each window of the chart needs.
  const windows = [
    [HOUR_MS, 15_000],
    [DAY_MS, 3 * MINUTE_MS],
    [KEPT_DAYS * DAY_MS, 20 * MINUTE_MS],
  ];
  let from = 15_000;
  for (const [until, step] of windows) {
    for (let back = from; back < until; back += step) {
      const at = ago(now, back);
      const share =
        0.33 +
        0.16 * schoolLoad(at) +
        0.02 * chance(at.getTime()) +
        0.05 * ((back / DAY_MS) % 7 < 3.5 ? 1 : 0);
      app.add('server_memory_samples', {
        sampled_at: at,
        used_bytes: Math.round(total * share),
        total_bytes: total,
      });
    }
    from = until;
  }

  const databases = [
    [
      app,
      'app',
      6_400_000,
      [
        'items',
        'user_activity',
        'notes',
        'security_events',
        'keep_checked',
        'assets',
      ],
    ],
    [
      auth,
      'auth',
      1_900_000,
      ['refresh_tokens', 'security_events', 'accounts', 'oauth_accounts'],
    ],
  ];
  for (const [rows, name, size, tables] of databases) {
    // No backup ever runs here, so the seeded one never counts as late.
    rows.add('worker_heartbeats', {
      worker: 'database-backup',
      succeeded_at: new Date(now.getTime() + 365 * DAY_MS),
    });
    for (let back = 1; back <= KEPT_DAYS; back++) {
      const day = ago(now, back * DAY_MS);
      tables.forEach((table, i) => {
        rows.add('table_sizes', {
          day: isoDay(day),
          table_name: table,
          total_bytes: Math.round((60_000 * (KEPT_DAYS - back + 8)) / (i + 1)),
        });
      });
      // One night the backup failed.
      if (back === 9) continue;
      const completed = new Date(
        day.getFullYear(),
        day.getMonth(),
        day.getDate() + 1,
        3,
        between(1, 6, name, back),
      );
      if (completed > now) continue;
      rows.add('database_backups', {
        name: `olauda-${name}-${isoDay(completed)}T0300.dump.enc`,
        size_bytes: Math.round(size * (1 - back * 0.006)),
        completed_at: completed,
      });
    }
  }
}
