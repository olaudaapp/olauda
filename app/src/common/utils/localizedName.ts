import type { LocalizedNameDto } from '@/api/schema';

/** A name the API gives in German and English, in the app's language. */
export const localizedName = (name: LocalizedNameDto, locale: string) =>
  locale === 'en' ? name.en : name.de;
