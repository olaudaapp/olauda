import builtInSubjectEntries from 'virtual:built-in-subjects';
import {
  DALTON_SUBJECT_KEY,
  type CourseNames,
  type CourseType,
} from '@/modules/courses/types';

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
 * The type belongs to the course, so two courses of the same subject stay
 * distinguishable in a list. Its name depends on the state the school is in,
 * and few states have one for what is beside the two levels.
 */
export function courseTypeHint(
  courseType: CourseType | null | undefined,
  names: CourseNames | undefined,
  t: Translate,
): string | undefined {
  if (!courseType || !names) return undefined;
  if (courseType === 'zk') {
    return names.hasZusatzkurse
      ? t('courses.type_abbreviations.zk')
      : undefined;
  }
  return t(`courses.type_abbreviations.${names.levels}.${courseType}`);
}

/** The name of a subject category, also of the other group type's. */
export function categoryLabel(
  category: string,
  t: Translate,
  te: TranslationExists,
): string {
  const key = `courses.categories.${category}`;
  return te(key) ? t(key) : category.toUpperCase();
}

/** A course as a picker lists it, with its type when it has one. */
export function courseOptionLabel(
  course: { name: string; courseType?: CourseType | null },
  names: CourseNames | undefined,
  t: Translate,
  te: TranslationExists,
): string {
  const label = courseLabel(course.name, t, te);
  const typeHint = courseTypeHint(course.courseType, names, t);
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

/**
 * The subject of something in a list of the member's own things. One of
 * another course says whose it is.
 */
export const ownSubjectDisplay = (
  {
    subjectName,
    courseName,
    takesCourse,
  }: { subjectName: string; courseName?: string | null; takesCourse: boolean },
  t: Translate,
  te: TranslationExists,
): string =>
  formatSubjectDisplay(subjectName, takesCourse ? null : courseName, t, te);

// Strips the combining dot JS leaves after lowercasing Turkish `İ`, so
// "İngilizce" and "ingilizce" fold to the same key.
const normalizeSubjectName = (value: string) =>
  value.trim().replace(/İ/g, 'i').toLowerCase();

const BUILT_IN_SUBJECT_KEYS = new Map<string, string>(
  builtInSubjectEntries.filter(([, key]) => key !== DALTON_SUBJECT_KEY),
);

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
