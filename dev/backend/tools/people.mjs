/* Who there is, and what the signed-in user may do: read and changed. */
import { DATABASES, withClient } from '../databases.mjs';

const ROLE_IDS = { admin: 2, moderator: 3, user: 4 };

const notice = (audience, event) => JSON.stringify({ audience, event });

/** Has the app reload what a change behind its back made stale. */
export function announce(db, notices) {
  return db.query(
    `SELECT pg_notify('realtime', payload) FROM unnest($1::text[]) AS payload`,
    [notices],
  );
}

export const RESYNC = notice({ to: 'everyone' }, { scope: 'resync' });

export function readUser(config, userId) {
  return withClient(config, DATABASES.api, async (db) => {
    const { rows } = await db.query(
      `SELECT u.id, u.name, u.email,
              EXISTS (SELECT 1 FROM user_roles WHERE user_id = u.id AND tenant_id IS NULL AND role_id = 1) AS superadmin,
              COALESCE((
                SELECT json_agg(json_build_object(
                  'id', g.id,
                  'name', g.name,
                  'role', CASE WHEN g.owner_id = u.id THEN 'owner' ELSE r.name END,
                  'muted', EXISTS (SELECT 1 FROM group_mutes WHERE tenant_id = g.id AND user_id = u.id)
                ) ORDER BY g.id = u.last_active_group_id DESC NULLS LAST, g.created_at DESC)
                FROM user_roles ur
                JOIN groups g ON g.id = ur.tenant_id
                JOIN roles r ON r.id = ur.role_id
                WHERE ur.user_id = u.id
              ), '[]') AS groups
       FROM users u WHERE u.id = $1`,
      [userId],
    );
    return rows[0] ?? null;
  });
}

export function searchUsers(config, text) {
  return withClient(config, DATABASES.api, async (db) => {
    const { rows } = await db.query(
      `SELECT u.id, u.name, u.email,
              (SELECT string_agg(g.name, ', ') FROM user_roles ur JOIN groups g ON g.id = ur.tenant_id
               WHERE ur.user_id = u.id) AS groups
       FROM users u
       WHERE u.name ILIKE $1 OR u.email ILIKE $1
       ORDER BY u.name LIMIT 30`,
      [`%${text.replace(/[%_\\]/g, '\\$&')}%`],
    );
    return rows;
  });
}

export function findUserId(config, email) {
  return withClient(config, DATABASES.api, async (db) => {
    const { rows } = await db.query('SELECT id FROM users WHERE email = $1', [
      email,
    ]);
    return rows[0]?.id ?? null;
  });
}

async function setRole(db, userId, groupId, role) {
  if (role === 'owner') {
    await db.query('UPDATE groups SET owner_id = $2 WHERE id = $1', [
      groupId,
      userId,
    ]);
    await db.query(
      'UPDATE user_roles SET role_id = 2 WHERE tenant_id = $1 AND user_id = $2',
      [groupId, userId],
    );
    await db.query(
      'DELETE FROM group_mutes WHERE tenant_id = $1 AND user_id = $2',
      [groupId, userId],
    );
    return;
  }
  if (!(role in ROLE_IDS)) throw new Error(`Unknown role: ${role}`);
  // A group always has an owner: the highest other member takes over.
  const { rowCount } = await db.query(
    `UPDATE groups SET owner_id = heir.user_id
     FROM (SELECT user_id FROM user_roles WHERE tenant_id = $1 AND user_id <> $2
           ORDER BY role_id, assigned_at LIMIT 1) heir
     WHERE id = $1 AND owner_id = $2`,
    [groupId, userId],
  );
  const {
    rows: [{ owned }],
  } = await db.query(
    'SELECT owner_id = $2 AS owned FROM groups WHERE id = $1',
    [groupId, userId],
  );
  if (!rowCount && owned)
    throw new Error('Nobody else is in this group to own it.');
  await db.query(
    'UPDATE user_roles SET role_id = $3 WHERE tenant_id = $1 AND user_id = $2',
    [groupId, userId, ROLE_IDS[role]],
  );
}

export function changeStanding(
  config,
  userId,
  { groupId, role, muted, superadmin },
) {
  return withClient(config, DATABASES.api, async (db) => {
    await db.query('BEGIN');
    if (superadmin === true) {
      await db.query(
        `INSERT INTO user_roles (user_id, tenant_id, role_id)
         SELECT $1, NULL, 1 WHERE NOT EXISTS (
           SELECT 1 FROM user_roles WHERE user_id = $1 AND tenant_id IS NULL AND role_id = 1)`,
        [userId],
      );
    }
    if (superadmin === false) {
      await db.query(
        'DELETE FROM user_roles WHERE user_id = $1 AND tenant_id IS NULL AND role_id = 1',
        [userId],
      );
    }
    if (groupId && role) await setRole(db, userId, groupId, role);
    if (groupId && muted === true) {
      await db.query(
        'INSERT INTO group_mutes (tenant_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [groupId, userId],
      );
    }
    if (groupId && muted === false) {
      await db.query(
        'DELETE FROM group_mutes WHERE tenant_id = $1 AND user_id = $2',
        [groupId, userId],
      );
    }
    await announce(db, [
      notice({ to: 'user', id: userId }, { scope: 'account', topic: 'groups' }),
      RESYNC,
    ]);
    await db.query('COMMIT');
  });
}
