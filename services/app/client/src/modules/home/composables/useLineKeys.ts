import { useI18n } from 'vue-i18n';

/** Lists the keys of the lines a text holds to pick from. */
export function useLineKeys() {
  const i18n = useI18n();

  return (key: string): string[] =>
    Array.from({ length: i18n.tm(key)?.length ?? 0 }, (_, i) => `${key}.${i}`);
}
