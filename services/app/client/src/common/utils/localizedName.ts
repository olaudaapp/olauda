import type { LocalizedNameDto } from '@/api/schema';

/** A name the API gives in each supported language, in the app's language. */
export function localizedName(name: LocalizedNameDto, locale: string): string {
  switch (locale) {
    case 'de':
      return name.de;
    case 'en':
      return name.en;
    case 'es':
      return name.es;
    case 'fr':
      return name.fr;
    case 'tr':
      return name.tr;
    default:
      return name.en;
  }
}
