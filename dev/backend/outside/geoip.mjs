/* The GeoIP service (services/geoip), which needs a MaxMind key to run. */
import { sendJson } from './http.mjs';

const PLACES = {
  cologne: ['Cologne', 'Germany', 'DE', 'DE-NW'],
  hamburg: ['Hamburg', 'Germany', 'DE', 'DE-HH'],
  munich: ['Munich', 'Germany', 'DE', 'DE-BY'],
  vienna: ['Vienna', 'Austria', 'AT', 'AT-9'],
  istanbul: ['Istanbul', 'Türkiye', 'TR', 'TR-34'],
  lagos: ['Lagos', 'Nigeria', 'NG', 'NG-LA'],
};

/** Where this computer is taken to be. */
export const modes = {
  cologne: 'You are in Cologne',
  munich: 'You are in Munich',
  vienna: 'You are in Vienna',
  istanbul: 'You are in Istanbul',
  unknown: 'Place unknown',
  down: 'Unreachable',
};

/** The networks the seeded sessions and security events come from. */
export const SEEDED_NETWORKS = {
  '91.12.44.': 'cologne',
  '80.187.98.': 'cologne',
  '217.86.150.': 'hamburg',
  '88.217.36.': 'munich',
  '178.115.40.': 'vienna',
  '85.105.12.': 'istanbul',
  '102.89.34.': 'lagos',
};

export function handle({ response, path, mode }) {
  if (path === '/health') return sendJson(response, 200, { status: 'ok' });
  const ip = decodeURIComponent(/^\/lookup\/(.+)$/.exec(path)?.[1] ?? '');
  const seeded = Object.entries(SEEDED_NETWORKS).find(([prefix]) =>
    ip.startsWith(prefix),
  )?.[1];
  const place = PLACES[seeded ?? mode];
  if (!ip || !place) return sendJson(response, 404, { error: 'Not found' });

  const [city, country, code, subdivision] = place;
  return sendJson(response, 200, {
    ip,
    city,
    country,
    country_code: code,
    subdivision,
    subdivisions: [subdivision],
    is_local: false,
  });
}
