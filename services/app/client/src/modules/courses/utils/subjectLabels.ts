import deCourses from '@/i18n/locales/de/courses.json';
import enCourses from '@/i18n/locales/en/courses.json';
import esCourses from '@/i18n/locales/es/courses.json';
import frCourses from '@/i18n/locales/fr/courses.json';
import trCourses from '@/i18n/locales/tr/courses.json';
import { DALTON_SUBJECT_KEY, type CourseType } from '@/modules/courses/types';

type Translate = (key: string) => string;
type TranslationExists = (key: string) => boolean;

/**
 * Subjects picked from the built-in list are stored by their translation key
 * (`math`), everything else by the name the owner typed. Every place that shows
 * a subject goes through here, so both kinds read the same in every language.
 */
export function subjectLabel(
  name: string,
  t: Translate,
  te: TranslationExists,
): string {
  const key =
    name === DALTON_SUBJECT_KEY ? DALTON_SUBJECT_KEY : builtInSubjectKey(name);
  return key && te(`courses.subjects.${key}`)
    ? t(`courses.subjects.${key}`)
    : name;
}

/**
 * Course names are typed in freely; only a leading title is localised, unless
 * the whole name is a built-in subject (WPU courses are named after one).
 */
export function courseLabel(
  name: string,
  t: Translate,
  te: TranslationExists,
): string {
  const key = builtInSubjectKey(name);
  if (key && te(`courses.subjects.${key}`)) return t(`courses.subjects.${key}`);

  return name
    .replace(/^Herr\s+/, `${t('courses.teacher_titles.mr')} `)
    .replace(/^Frau\s+/, `${t('courses.teacher_titles.ms')} `);
}

/**
 * GK/LK/ZK belongs to the course, so two courses of the same subject stay
 * distinguishable in a list.
 */
export function courseTypeHint(
  courseType: CourseType | null | undefined,
  t: Translate,
  te: TranslationExists,
): string | undefined {
  const key = `courses.type_abbreviations.${courseType}`;
  return courseType && te(key) ? t(key) : undefined;
}

/** A course as a picker lists it, with its type when it has one. */
export function courseOptionLabel(
  course: { name: string; courseType?: CourseType | null },
  t: Translate,
  te: TranslationExists,
): string {
  const label = courseLabel(course.name, t, te);
  const typeHint = courseTypeHint(course.courseType, t, te);
  return typeHint ? `${label} (${typeHint})` : label;
}

export function formatSubjectDisplay(
  subjectName: string,
  courseName: string | null | undefined,
  t: Translate,
  te: TranslationExists,
): string {
  if (!courseName) return subjectLabel(subjectName, t, te);

  return `${subjectLabel(subjectName, t, te)} ${courseLabel(courseName, t, te)}`;
}

// Strips the combining dot JS leaves after lowercasing Turkish `İ`, so
// "İngilizce" and "ingilizce" fold to the same key.
const normalizeSubjectName = (value: string) =>
  value.trim().replace(/İ/g, 'i').toLowerCase();

const BUILT_IN_SUBJECT_KEYS = (() => {
  const byLabel = new Map<string, string>();
  for (const subjects of [
    deCourses.subjects,
    enCourses.subjects,
    esCourses.subjects,
    frCourses.subjects,
    trCourses.subjects,
  ]) {
    for (const [key, label] of Object.entries(subjects)) {
      if (key === DALTON_SUBJECT_KEY) continue;
      byLabel.set(normalizeSubjectName(key), key);
      byLabel.set(normalizeSubjectName(label), key);
    }
  }
  return byLabel;
})();

/**
 * The built-in key a typed name stands for, in any language: an owner typing
 * "Mathe" or "Math" means the translated `math` subject, not a second one that
 * only ever reads "Mathe".
 */
export function builtInSubjectKey(typedName: string): string | undefined {
  return (
    BUILT_IN_SUBJECT_KEYS.get(normalizeSubjectName(typedName)) ??
    BUILT_IN_SUBJECT_KEYS.get(typedName.trim().toLocaleLowerCase('tr'))
  );
}
