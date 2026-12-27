/* The Hetzner Cloud API, as far as common/hetzner.rs reads it. */
import { sendJson } from './http.mjs';
import { noise, schoolLoad } from './noise.mjs';

export const modes = {
  works: 'Works',
  busy: 'Server under heavy load',
  gaps: 'Gaps in the data',
  slow: 'Slow',
  token: 'Token rejected',
  missing: 'Server not found',
  down: 'Unreachable',
};

const CORES = 4;

function sample(seconds, mode) {
  const load = schoolLoad(new Date(seconds * 1000));
  const jitter = (salt) => noise(seconds, salt);
  // The nightly backup at three.
  const date = new Date(seconds * 1000);
  const backup = date.getHours() === 3 && date.getMinutes() < 12 ? 1 : 0;
  const spike = jitter('spike') > 0.985 ? jitter('height') * 90 : 0;
  const busy = mode === 'busy' ? 230 + jitter('busy') * 110 : 0;
  return {
    cpu: 5 + load * 70 + jitter('cpu') * 9 + backup * 85 + spike + busy,
    in: 9_000 + load * 210_000 * (0.6 + jitter('in')) + busy * 4_000,
    out:
      24_000 +
      load * 1_100_000 * (0.6 + jitter('out')) +
      backup * 6_500_000 +
      busy * 21_000,
  };
}

function series(start, end, step, mode) {
  const cpu = [];
  const networkIn = [];
  const networkOut = [];
  for (let time = Math.ceil(start / step) * step; time <= end; time += step) {
    // Hetzner writes a missing sample as "NaN".
    const missing =
      mode === 'gaps' && noise(Math.floor(time / step / 14)) > 0.7;
    const values = sample(time, mode);
    const text = (value) => (missing ? 'NaN' : String(value));
    cpu.push([time, text(Math.min(values.cpu, CORES * 100))]);
    networkIn.push([time, text(values.in)]);
    networkOut.push([time, text(values.out)]);
  }
  return {
    cpu: { values: cpu },
    'network.0.bandwidth.in': { values: networkIn },
    'network.0.bandwidth.out': { values: networkOut },
  };
}

export function handle({ response, url, path, mode }) {
  const refuse = (status, code) =>
    sendJson(response, status, { error: { code, message: code } });
  if (mode === 'token') return refuse(401, 'unauthorized');
  if (mode === 'missing') return refuse(404, 'not_found');

  if (/^\/v1\/servers\/\d+$/.test(path)) {
    return sendJson(response, 200, {
      server: { server_type: { name: 'cx33', cores: CORES, memory: 8 } },
    });
  }
  if (/^\/v1\/servers\/\d+\/metrics$/.test(path)) {
    const seconds = (name) => Date.parse(url.searchParams.get(name)) / 1000;
    const [start, end] = [seconds('start'), seconds('end')];
    const step = Number(url.searchParams.get('step')) || 60;
    return sendJson(response, 200, {
      metrics: {
        start,
        end,
        step,
        time_series: series(start, end, step, mode),
      },
    });
  }
  return refuse(404, 'not_found');
}
