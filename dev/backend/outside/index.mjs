/*
 * Stands in for every service outside the servers. Each has modes, which the
 * dev panel switches between to show how the app copes.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { optedIn } from '../environment.mjs';
import * as cloudinary from './cloudinary.mjs';
import { FileStore } from './file-store.mjs';
import * as gemini from './gemini.mjs';
import * as geoip from './geoip.mjs';
import * as gotenberg from './gotenberg.mjs';
import * as hetzner from './hetzner.mjs';
import * as holidays from './holidays.mjs';
import { sendJson } from './http.mjs';
import * as resend from './resend.mjs';

const SERVICES = {
  holidays: { name: 'School days', ...holidays },
  gemini: { name: 'Gemini', ...gemini },
  resend: { name: 'Email (Resend)', ...resend },
  cloudinary: { name: 'Files (Cloudinary)', ...cloudinary },
  gotenberg: { name: 'Office to PDF (Gotenberg)', ...gotenberg },
  hetzner: { name: 'Server metrics (Hetzner)', ...hetzner },
  geoip: { name: 'Location (GeoIP)', ...geoip },
};

const SLOW_MS = 5_000;

export class OutsideServices {
  #file;
  #modes;

  constructor(stateDir) {
    this.#file = path.join(stateDir, 'modes.json');
    const saved = existsSync(this.#file)
      ? JSON.parse(readFileSync(this.#file, 'utf8'))
      : {};
    this.#modes = Object.fromEntries(
      Object.entries(SERVICES).map(([id, { modes }]) => [
        id,
        saved[id] in modes ? saved[id] : Object.keys(modes)[0],
      ]),
    );
    this.store = new FileStore(stateDir);
    this.mailbox = new resend.Mailbox(stateDir);
    this.realKeys = optedIn();
  }

  list() {
    return Object.entries(SERVICES).map(([id, { name, modes }]) => ({
      id,
      name,
      mode: this.#modes[id],
      modes: Object.entries(modes).map(([value, label]) => ({ value, label })),
    }));
  }

  setMode(id, mode) {
    if (!(mode in (SERVICES[id]?.modes ?? {}))) {
      throw new Error(`Unknown mode: ${id} ${mode}`);
    }
    this.#modes[id] = mode;
    writeFileSync(this.#file, JSON.stringify(this.#modes));
  }

  resetModes() {
    for (const [id, { modes }] of Object.entries(SERVICES)) {
      this.setMode(id, Object.keys(modes)[0]);
    }
  }

  /** Answers `/<service>/…`. */
  async handle(request, response, url, route) {
    const [, id, rest] = /^\/(\w+)(\/.*)?$/.exec(route) ?? [];
    const service = SERVICES[id];
    if (!service) return sendJson(response, 404, { error: 'Unknown service' });

    const mode = this.#modes[id];
    if (mode === 'down') return request.socket.destroy();
    if (mode === 'slow') await sleep(SLOW_MS);
    return service.handle({
      request,
      response,
      url,
      path: rest ?? '/',
      mode,
      store: this.store,
      mailbox: this.mailbox,
      realKeys: this.realKeys,
    });
  }
}
