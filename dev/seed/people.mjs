/*
 * Who uses the seeded groups. The first ones are for developers to sign in as,
 * each standing for a situation; the rest fill classes.
 */
import { id, pick, chance, shuffled } from './random.mjs';

export const EMAIL_DOMAIN = 'olauda.test';

/**
 * `key` names the account in the dev panel and before the @. `for` says what
 * to sign in as them for.
 */
export const PERSONAS = [
  {
    key: 'jonas',
    name: 'Jonas Brandt',
    for: 'Owner of 10b, in three more groups',
    avatar: 'dog',
  },
  {
    key: 'berger',
    name: 'Fr. Berger',
    for: 'Admin of 10b, the class teacher',
    preferences: { theme: 'light' },
  },
  {
    key: 'emily',
    name: 'emily :)',
    for: 'Moderator of 10b',
    avatar: 'sunset',
    google: true,
  },
  {
    key: 'ben',
    name: 'Ben💀',
    for: 'Member of 10b, with unread announcements',
    avatar: 'game',
  },
  { key: 'kaan', name: 'kaan61', for: 'Muted in 10b', google: true },
  {
    key: 'paula',
    name: 'Paula Wieczorek',
    for: 'Abitur year, courses picked',
    avatar: 'cat',
    apple: true,
  },
  { key: 'lina', name: 'Lina', for: 'Abitur year, has yet to pick courses' },
  {
    key: 'aylin',
    name: 'Aylin Yıldız',
    for: 'Owner of the Abitur year, app in Turkish',
    preferences: { language: 'tr', theme: 'dark' },
    avatar: 'flowers',
  },
  {
    key: 'chloe',
    name: 'Chloé Lefèvre',
    for: 'Owner of a class in France, app in French',
    preferences: { language: 'fr' },
  },
  {
    key: 'zoe',
    name: 'zoé hartmann-ferreira dos santos (zoe hf)',
    for: 'In every group, long name, AI assistant connected',
    preferences: { language: 'en' },
  },
  {
    key: 'tarek',
    name: 'Tarek',
    for: 'Two-factor authentication on',
    twoFactor: true,
  },
  {
    key: 'neu',
    name: 'witty-otter',
    for: 'Signed up just now, no group',
    isNew: true,
  },
  {
    key: 'admin',
    name: 'Sam (Olauda)',
    for: 'Superadmin without a group',
    superadmin: true,
  },
  { key: 'gebannt', name: 'xX_nitro_Xx', for: 'Banned account', banned: true },
];

const FIRST_NAMES =
  'Mia Leon Emma Noah Hannah Paul Sofia Finn Lea Luca Yusuf Elif Ali Zeynep Mert Defne Emir Ayşe Lukas Marie Elias Lena Felix Clara Maximilian Johanna Moritz Ida Anton Greta Jakub Zuzanna Oskar Maja Kacper Nikita Alina Dmitri Darya Amira Omar Layla Hamza Nour Ibrahim Malik Fatou Kwame Aisha Thảo Minh Linh Giulia Matteo Alessia Lorenzo Carla Diego Inés Tim Tom Jan Nele Fiete Jette Bjarne Merle Levin Romy Jule Till Pia Ole Kilian Vincent Amelie Charlotte Ben Lotte Theo Mila Henri Ella Juna Mats Frieda Emil Matilda Samuel Noemi Rafael Selin Can Deniz Arda Mina Robin Alex Toni'.split(
    ' ',
  );
const LAST_NAMES =
  'Müller Schmidt Schneider Fischer Weber Meyer Wagner Becker Schulz Hoffmann Koch Bauer Richter Klein Wolf Schröder Neumann Schwarz Zimmermann Braun Krüger Hofmann Hartmann Lange Schmitt Werner Krause Lehmann Yılmaz Kaya Demir Şahin Çelik Öztürk Arslan Kowalski Nowak Wiśniewski Zielińska Ivanov Petrova Nguyen Trần Rossi Russo García López Hassan Khalil Haddad Mensah Diallo Okafor Köhler Schäfer Voß Größmann von-der-Heide'.split(
    ' ',
  );
const NICKNAMES = [
  'lxna.m',
  'MAXI',
  'nicht leon',
  'yusuf✌️',
  'der echte paul',
  'hannah 🌷',
  '…',
  'Tim T.',
  'tim t',
  'Tim',
  'lea lea lea',
  'Mathegenie (nicht)',
  'noah10b',
  'IBOO',
  'sofi',
  'Schüler 14',
  'brokkoli',
  'emma_mhr',
  'Dr. Prof. Finn',
  'j',
  'ⒶⓁⒺⓍ',
  'mert1907',
  'ich',
];

/** Written as pupils write their names: some in full, many not. */
function writtenName(first, last, ...seed) {
  const style = chance(...seed, 'style');
  if (style < 0.42) return `${first} ${last}`;
  if (style < 0.6) return first;
  if (style < 0.72) return `${first} ${last[0]}.`;
  if (style < 0.84) return first.toLowerCase();
  if (style < 0.9) return `${first.toLowerCase()} ${last.toLowerCase()}`;
  return pick(NICKNAMES, ...seed, 'nickname');
}

const ascii = (text) =>
  text
    .replaceAll('ß', 'ss')
    .replaceAll('ı', 'i')
    .normalize('NFD')
    .replace(/[^\w.-]/g, '')
    .toLowerCase();

const AVATARS = [
  'cat',
  'dog',
  'sunset',
  'game',
  'flowers',
  'football',
  'plain',
];

/** `count` pupils, the same ones on every reset. */
export function classmates(count) {
  const firsts = shuffled(FIRST_NAMES, 'first');
  return Array.from({ length: count }, (_, i) => {
    const first = firsts[i % firsts.length];
    const last = pick(LAST_NAMES, i, 'last');
    const key = `${ascii(first)}.${ascii(last)}${i}`;
    const signIn = chance(i, 'sign-in');
    return {
      key,
      name: writtenName(first, last, i),
      avatar:
        chance(i, 'has-avatar') < 0.45 ? pick(AVATARS, i, 'avatar') : undefined,
      google: signIn < 0.5,
      apple: signIn >= 0.5 && signIn < 0.62,
      preferences: chance(i, 'theme') < 0.3 ? { theme: 'dark' } : undefined,
    };
  });
}

export const personId = (key) => id('user', key);
export const emailOf = (key) => `${key}@${EMAIL_DOMAIN}`;
