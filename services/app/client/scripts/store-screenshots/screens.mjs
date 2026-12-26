/*
 * The screens the store screenshots show, for the browser (`generate.mjs`) and
 * for the iOS app (`demoApp.mjs`) alike.
 */
import de from '../../src/i18n/locales/de/tasks.json' with { type: 'json' };
import en from '../../src/i18n/locales/en/tasks.json' with { type: 'json' };
import es from '../../src/i18n/locales/es/tasks.json' with { type: 'json' };
import fr from '../../src/i18n/locales/fr/tasks.json' with { type: 'json' };
import tr from '../../src/i18n/locales/tr/tasks.json' with { type: 'json' };
import { BREAK_NOW, GROUP, MORNING_NOW, NOW, id } from './demoClass.mjs';

const TASK_TEXTS = { de, en, es, fr, tr };

// Matches the place the demo's times are set in.
export const TIME_ZONE = 'Europe/Berlin';

export const BROWSER_LOCALE = {
  de: 'de-DE',
  en: 'en-US',
  es: 'es-PE',
  fr: 'fr-FR',
  tr: 'tr-TR',
};

/** Each screen, and when it is shown. */
export const SCREENS = [
  // Before school, when home shows the whole day.
  { name: 'home', path: `/groups/${GROUP}/home`, time: MORNING_NOW },
  { name: 'tasks', path: `/groups/${GROUP}/tasks`, time: NOW },
  // In a break, so the marker of the present time sits between two lessons.
  { name: 'schedule', path: `/groups/${GROUP}/schedule`, time: BREAK_NOW },
  {
    name: 'solution',
    path: `/groups/${GROUP}/tasks/${id(1001)}`,
    time: NOW,
    opensSolution: true,
  },
];

// The home greeting is picked with Math.random; the lowest number picks the
// first one written for the morning, in every language.
export const FIRST_GREETING_PICK = 0;

export const showSolutionLabel = (locale) =>
  TASK_TEXTS[locale].actions.show_solution;
