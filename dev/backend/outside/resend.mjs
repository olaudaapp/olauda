/* Resend: keeps every email for the mailbox instead of sending it. */
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { readJson, sendJson } from './http.mjs';
import { noise } from './noise.mjs';

export const modes = {
  works: 'Works',
  quota: 'Quota nearly used up',
  key: 'Key rejected',
  down: 'Unreachable',
};

const KEPT = 200;
const DAY_MS = 86_400_000;
const MONTHLY_LIMIT = 3_000;

export class Mailbox {
  #file;
  #mails;

  constructor(stateDir) {
    this.#file = path.join(stateDir, 'mails.json');
    this.#mails = existsSync(this.#file)
      ? JSON.parse(readFileSync(this.#file, 'utf8'))
      : [];
  }

  /** Newest first. */
  get mails() {
    return this.#mails;
  }

  add({ to, subject, html, text }) {
    const mail = {
      id: randomUUID(),
      to: [to].flat().join(', '),
      subject,
      html,
      text,
      // Codes are what a developer opens the mailbox for.
      code: /\b(\d{6})\b/.exec(text ?? '')?.[1] ?? null,
      sentAt: new Date().toISOString(),
    };
    this.#mails = [mail, ...this.#mails].slice(0, KEPT);
    this.#save();
    return mail;
  }

  clear() {
    this.#mails = [];
    this.#save();
  }

  #save() {
    writeFileSync(this.#file, JSON.stringify(this.#mails));
  }
}

function dailyMetrics(from, to, mailbox) {
  const days = [];
  for (let time = Date.parse(from); time <= Date.parse(to); time += DAY_MS) {
    const day = new Date(time).toISOString().slice(0, 10);
    const weekend = [0, 6].includes(new Date(time).getUTCDay());
    const really = mailbox.mails.filter((m) => m.sentAt.startsWith(day)).length;
    // One day the app was handed round at a school.
    const rush = noise(day, 'rush') > 0.94 ? 140 : 0;
    days.push({
      period: day,
      sent: Math.round((weekend ? 6 : 19) + noise(day) * 22 + rush) + really,
      bounced:
        noise(day, 'bounced') > 0.55 ? Math.ceil(noise(day, 'n') * 3) : 0,
      failed: noise(day, 'failed') > 0.93 ? 1 : 0,
      suppressed: noise(day, 'suppressed') > 0.9 ? 1 : 0,
    });
  }
  return days;
}

function usage(mode) {
  const now = new Date();
  const used = mode === 'quota' ? 2_967 : 180 + now.getUTCDate() * 31;
  const period = (count, limit, resetsAt) => ({
    used: count,
    ...(limit && { limit }),
    sent: count,
    received: 0,
    resets_at: resetsAt.toISOString(),
  });
  const tomorrow = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1),
  );
  const nextMonth = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1),
  );
  return {
    object: 'usage',
    emails: {
      daily: period(24, 100, tomorrow),
      monthly: period(used, MONTHLY_LIMIT, nextMonth),
    },
    contacts: { used: 0, limit: 1_000 },
    segments: { used: 0, limit: 3 },
    broadcasts: { used: 0 },
    ai_credits: { used: 0 },
    automation_runs: { used: 0, limit: 0, resets_at: nextMonth.toISOString() },
    domains: { used: 1, limit: 1 },
    rate_limit: { limit: 5, duration: '1s' },
  };
}

export async function handle({
  request,
  response,
  url,
  path: route,
  mode,
  mailbox,
}) {
  if (mode === 'key') {
    return sendJson(response, 401, {
      statusCode: 401,
      name: 'restricted_api_key',
      message: 'This API key is restricted to only send emails',
    });
  }
  if (request.method === 'POST' && route === '/emails') {
    const mail = mailbox.add(await readJson(request));
    return sendJson(response, 200, { id: mail.id });
  }
  if (route === '/emails/metrics') {
    const [from, to] = ['start_date', 'end_date'].map((name) =>
      url.searchParams.get(name),
    );
    const data = dailyMetrics(from, to, mailbox);
    return sendJson(response, 200, {
      object: 'metrics',
      start_date: from,
      end_date: to,
      metrics: ['sent', 'bounced', 'failed', 'suppressed'],
      dimensions: ['period'],
      granularity: 'daily',
      totals: {},
      data,
    });
  }
  if (route === '/usage') return sendJson(response, 200, usage(mode));
  return sendJson(response, 404, {
    statusCode: 404,
    name: 'not_found',
    message: 'The local stack does not answer this.',
  });
}
