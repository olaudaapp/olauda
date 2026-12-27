/*
 * The dev tools' own server: answers for the outside services under
 * `/outside`, and for the panel in the browser under `/__dev`, which both
 * Vite servers pass on. Listens on this computer only.
 */
import { createReadStream } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { PERSONAS, emailOf } from '../seed/people.mjs';
import { DATABASES, withClient } from './databases.mjs';
import { readJson, sendJson } from './outside/http.mjs';
import { REPO } from './paths.mjs';
import { happen, happenings } from './tools/happenings.mjs';
import {
  RESYNC,
  announce,
  changeStanding,
  findUserId,
  readUser,
  searchUsers,
} from './tools/people.mjs';
import { endSessionElsewhere, signIn, signedInUser } from './tools/sign-in.mjs';

const SCRIPTS = ['panel.mjs', 'browser.js'];

export function startControl({ config, outside, stack }) {
  const allowedOrigins = [
    config.appOrigin,
    config.authOrigin,
    config.controlUrl,
  ];

  const routes = {
    'GET /state': async (request) => {
      const userId = await signedInUser(config, request);
      return {
        ready: stack.ready,
        appUrl: config.appOrigin,
        user: userId && (await readUser(config, userId)),
        personas: PERSONAS.map(({ key, name, for: purpose }) => ({
          key,
          name,
          email: emailOf(key),
          purpose,
        })),
        services: outside.list(),
        happenings,
        mails: outside.mailbox.mails
          .slice(0, 8)
          .map(({ id, to, subject, code, sentAt }) => ({
            id,
            to,
            subject,
            code,
            sentAt,
          })),
      };
    },

    'GET /people': async (_, url) =>
      searchUsers(config, url.searchParams.get('q') ?? ''),

    'POST /sign-in': async (request, _, response) => {
      const { email } = await readJson(request);
      const userId = await findUserId(config, email);
      if (!userId) throw new Error(`No account ${email}`);
      const cookies = await signIn(config, userId, {
        userAgent: request.headers['user-agent'] ?? '',
        ip: '127.0.0.1',
      });
      response.setHeader('set-cookie', cookies);
      return {};
    },

    'POST /standing': async (request) => {
      const userId = await signedInUser(config, request);
      if (!userId) throw new Error('Nobody is signed in.');
      await changeStanding(config, userId, await readJson(request));
      return readUser(config, userId);
    },

    'POST /end-session': async (request) => {
      await endSessionElsewhere(config, request);
      return {
        message: 'Signed out elsewhere. It arrives within five seconds.',
      };
    },

    'POST /happen': async (request) => {
      const { what, groupId } = await readJson(request);
      const userId = await signedInUser(config, request);
      return { message: await happen(config, what, groupId, userId) };
    },

    'POST /services': async (request) => {
      const { id, mode } = await readJson(request);
      outside.setMode(id, mode);
      if (id === 'holidays') await stack.forgetHolidays();
      return {};
    },

    'POST /resync': async () => {
      await withClient(config, DATABASES.api, (db) => announce(db, [RESYNC]));
      return {};
    },

    'DELETE /mails': async () => {
      outside.mailbox.clear();
      return {};
    },

    'POST /reset': async () => {
      await stack.reset();
      return {};
    },
    'POST /rebuild': async () => {
      await stack.rebuild();
      return {};
    },
    'POST /stop': async () => {
      setTimeout(() => stack.stop(), 50);
      return {};
    },
  };

  async function handleTools(request, response, url, route) {
    // A page elsewhere must not reach this server through the browser.
    const { origin } = request.headers;
    if (origin && !allowedOrigins.includes(origin)) {
      return sendJson(response, 403, { error: 'Forbidden' });
    }
    if (SCRIPTS.includes(route.slice(1))) {
      response.writeHead(200, {
        'content-type': 'text/javascript; charset=utf-8',
        'cache-control': 'no-store',
      });
      return createReadStream(path.join(REPO, 'dev/client', route)).pipe(
        response,
      );
    }
    const mail = /^\/mails\/([\w-]+)$/.exec(route)?.[1];
    if (request.method === 'GET' && mail) {
      const found = outside.mailbox.mails.find(({ id }) => id === mail);
      response.writeHead(found ? 200 : 404, {
        'content-type': 'text/html; charset=utf-8',
        'content-security-policy':
          "default-src 'none'; style-src 'unsafe-inline'; img-src * data:",
      });
      return response.end(found?.html ?? 'Not found');
    }
    const handler = routes[`${request.method} ${route}`];
    if (!handler) return sendJson(response, 404, { error: 'Not found' });
    return sendJson(response, 200, await handler(request, url, response));
  }

  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url, config.controlUrl);
    const [, area, route] =
      /^\/(outside|__dev)(\/.*)$/.exec(url.pathname) ?? [];
    try {
      // DNS rebinding would arrive under another host name.
      if (
        !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(request.headers.host ?? '')
      ) {
        return sendJson(response, 403, { error: 'Forbidden' });
      }
      if (area === 'outside')
        return await outside.handle(request, response, url, route);
      if (area === '__dev')
        return await handleTools(request, response, url, route);
      return sendJson(response, 404, { error: 'Not found' });
    } catch (error) {
      if (!response.headersSent)
        sendJson(response, 500, { error: error.message });
      else response.destroy();
      stack.report(`${request.method} ${url.pathname}: ${error.message}`);
    }
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(config.ports.control, '127.0.0.1', () => resolve(server));
  });
}
