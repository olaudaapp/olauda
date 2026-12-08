import { computed, type Component, type ComputedRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { Filter, Languages, LayoutGrid, Moon, Sun, SunMoon } from '@lucide/vue';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { usePersonalization } from '@/modules/courses/composables/usePersonalization';
import { useOpenGroup } from '@/modules/groups/composables/useOpenGroup';
import { usePreferences } from '@/modules/account/composables/usePreferences';
import { isThemeMode } from '@/common/composables/useTheme';
import { isSupportedLocale } from '@/i18n';
import type { SearchMode, SearchView } from '@/modules/search/types';

interface Choice {
  id: string;
  label: string;
  icon: Component;
}

interface ChoiceView {
  title: string;
  placeholder: string;
  choices: Choice[];
  current: string;
  choose: (id: string) => unknown;
}

function choiceView({
  title,
  placeholder,
  choices,
  current,
  choose,
}: ChoiceView): SearchView {
  return {
    title,
    placeholder,
    sections: [
      {
        items: choices.map((choice) => ({
          ...choice,
          kind: 'option',
          checked: choice.id === current,
          run: () => choice.id !== current && choose(choice.id),
        })),
      },
    ],
  };
}

/** The views the full list's items open: one to pick a group or a setting from. */
export function usePickerSearchViews(): Record<
  Exclude<SearchMode, 'default'>,
  ComputedRef<SearchView>
> {
  const { t } = useI18n();
  const { activeGroupId, contextGroupId, userGroups, findGroup } = useGroups();
  const { openGroup } = useOpenGroup();
  const { currentTheme, currentLanguage, setTheme, setLanguage } =
    usePreferences();
  const { setPersonalization } = usePersonalization();

  const group = computed<SearchView>(() => ({
    title: t('groups.actions.switch'),
    placeholder: t('search.placeholders.group'),
    sections: [
      {
        items: userGroups.value.map((userGroup) => ({
          id: userGroup.id,
          label: userGroup.name,
          kind: 'link',
          avatar: { name: userGroup.name, picture: userGroup.avatarUrl },
          run: () =>
            userGroup.id !== activeGroupId.value && openGroup(userGroup.id),
        })),
      },
    ],
  }));

  const theme = computed(() =>
    choiceView({
      title: t('account.settings.theme.label'),
      placeholder: t('search.placeholders.theme'),
      choices: [
        {
          id: 'system',
          label: t('account.settings.theme.options.system'),
          icon: SunMoon,
        },
        {
          id: 'dark',
          label: t('account.settings.theme.options.dark'),
          icon: Moon,
        },
        {
          id: 'light',
          label: t('account.settings.theme.options.light'),
          icon: Sun,
        },
      ],
      current: currentTheme.value,
      choose: (id) => isThemeMode(id) && setTheme(id),
    }),
  );

  const language = computed(() =>
    choiceView({
      title: t('account.settings.language'),
      placeholder: t('search.placeholders.language'),
      choices: [
        { id: 'de', label: 'Deutsch', icon: Languages },
        { id: 'en', label: 'English', icon: Languages },
        { id: 'es', label: 'Español', icon: Languages },
        { id: 'fr', label: 'Français', icon: Languages },
        { id: 'tr', label: 'Türkçe', icon: Languages },
      ],
      current: currentLanguage.value,
      choose: (id) => isSupportedLocale(id) && setLanguage(id),
    }),
  );

  const personalization = computed(() => {
    const targetGroupId = contextGroupId.value;
    const isPersonalized = findGroup(targetGroupId)?.personalized ?? true;
    return choiceView({
      title: t('account.settings.personalization.label'),
      placeholder: t('search.placeholders.personalization'),
      choices: [
        {
          id: 'mine',
          label: t('account.settings.personalization.options.mine'),
          icon: Filter,
        },
        {
          id: 'all',
          label: t('account.settings.personalization.options.all'),
          icon: LayoutGrid,
        },
      ],
      current: isPersonalized ? 'mine' : 'all',
      choose: (id) =>
        targetGroupId && setPersonalization(targetGroupId, id === 'mine'),
    });
  });

  return { group, theme, language, personalization };
}
