/*
 * OpenHolidays. Real holidays would leave the schedule empty for a quarter of
 * the year, so where today falls is a choice here.
 */
import { sendJson } from './http.mjs';

export const modes = {
  school: 'School is on',
  today: 'Holidays today',
  soon: 'Holidays from next Monday',
  dayOff: 'Public holiday tomorrow',
  down: 'Unreachable',
};

const DAY_MS = 86_400_000;

const names = (de, en) => [
  { language: 'DE', text: de },
  { language: 'EN', text: en },
];

const STATES = [
  ['BB', 'Brandenburg', 'Brandenburg'],
  ['BE', 'Berlin', 'Berlin'],
  ['BW', 'Baden-Württemberg', 'Baden-Württemberg'],
  ['BY', 'Bayern', 'Bavaria'],
  ['HB', 'Bremen', 'Bremen'],
  ['HE', 'Hessen', 'Hesse'],
  ['HH', 'Hamburg', 'Hamburg'],
  ['MV', 'Mecklenburg-Vorpommern', 'Mecklenburg-Western Pomerania'],
  ['NI', 'Niedersachsen', 'Lower Saxony'],
  ['NW', 'Nordrhein-Westfalen', 'North Rhine-Westphalia'],
  ['RP', 'Rheinland-Pfalz', 'Rhineland-Palatinate'],
  ['SH', 'Schleswig-Holstein', 'Schleswig-Holstein'],
  ['SL', 'Saarland', 'Saarland'],
  ['SN', 'Sachsen', 'Saxony'],
  ['ST', 'Sachsen-Anhalt', 'Saxony-Anhalt'],
  ['TH', 'Thüringen', 'Thuringia'],
];

const COUNTRIES = [
  ['AT', 'Österreich', 'Austria'],
  ['CH', 'Schweiz', 'Switzerland'],
  ['DE', 'Deutschland', 'Germany'],
  ['ES', 'Spanien', 'Spain'],
  ['FR', 'Frankreich', 'France'],
];

const isoDay = (time) => {
  const date = new Date(time);
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

const holiday = (kind, start, end, de, en) => ({
  type: kind,
  startDate: start,
  endDate: end,
  name: names(de, en),
  nationwide: true,
  regionalScope: 'National',
  temporalScope: 'FullDay',
  subdivisions: [],
});

/** Days from `date` to the next Monday, at least one. */
const daysToMonday = (date) => (8 - date.getDay()) % 7 || 7;

export function holidaysFor(mode, now = new Date()) {
  const inDays = (days) => isoDay(now.getTime() + days * DAY_MS);
  const monday = daysToMonday(now);
  // Far enough away to leave the timetable alone, near enough to be shown.
  const upcoming = [
    holiday(
      'School',
      inDays(monday + 28),
      inDays(monday + 40),
      'Ferien',
      'Holidays',
    ),
    holiday(
      'Public',
      inDays(monday + 17),
      inDays(monday + 17),
      'Feiertag',
      'Public holiday',
    ),
  ];
  switch (mode) {
    case 'today':
      return [
        holiday('School', inDays(-5), inDays(monday + 6), 'Ferien', 'Holidays'),
      ];
    case 'soon':
      return [
        holiday(
          'School',
          inDays(monday),
          inDays(monday + 13),
          'Ferien',
          'Holidays',
        ),
      ];
    case 'dayOff':
      return [
        holiday('Public', inDays(1), inDays(1), 'Feiertag', 'Public holiday'),
        ...upcoming,
      ];
    default:
      return upcoming;
  }
}

export function handle({ response, url, path, mode }) {
  const country = url.searchParams.get('countryIsoCode');
  switch (path) {
    case '/Countries':
      return sendJson(
        response,
        200,
        COUNTRIES.map(([isoCode, de, en]) => ({
          isoCode,
          name: names(de, en),
        })),
      );
    case '/Subdivisions':
      return sendJson(
        response,
        200,
        country === 'DE'
          ? STATES.map(([code, de, en]) => ({
              code: `DE-${code}`,
              name: names(de, en),
              category: names('Bundesland', 'State'),
            }))
          : [],
      );
    case '/Groups':
      return sendJson(response, 200, []);
    case '/PublicHolidays':
    case '/SchoolHolidays': {
      const kind = path === '/PublicHolidays' ? 'Public' : 'School';
      const from = url.searchParams.get('validFrom');
      const to = url.searchParams.get('validTo');
      return sendJson(
        response,
        200,
        holidaysFor(mode).filter(
          (h) => h.type === kind && h.startDate <= to && h.endDate >= from,
        ),
      );
    }
    default:
      return sendJson(response, 404, { error: 'Not found' });
  }
}
