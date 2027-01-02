import { computed, type Component, type ComputedRef } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  DarkThemeIcon,
  LanguageIcon,
  LightThemeIcon,
  ThemeIcon,
} from '@/common/icons';
import type { GroupCreateAction } from '@/modules/groups/composables/useGroupCreateActions';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { usePersonalizedChoice } from '@/modules/courses/composables/usePersonalizedChoice';
import { useOpenGroup } from '@/modules/groups/composables/useOpenGroup';
import { usePreferences } from '@/modules/account/composables/usePreferences';
import { isThemeMode } from '@/common/composables/useTheme';
import { isSupportedLocale, LOCALE_OPTIONS } from '@/i18n';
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

/** The choices available inside each search subview. */
export function usePickerSearchViews(
  createActions: ComputedRef<GroupCreateAction[]>,
): Record<Exclude<SearchMode, 'default'>, ComputedRef<SearchView>> {
  const { t } = useI18n();
  const { activeGroupId, contextGroupId, userGroups } = useGroups();
  const { openGroup } = useOpenGroup();
  const { currentTheme, currentLanguage, setTheme, setLanguage } =
    usePreferences();
  const personalized = usePersonalizedChoice(contextGroupId);

  const add = computed<SearchView>(() => ({
    title: t('common.actions.add'),
    placeholder: t('search.placeholders.add'),
    sections: [
      {
        items: createActions.value
          .filter((action) => !action.disabled)
          .map((action) => ({
            ...action,
            kind: 'action',
          })),
      },
    ],
  }));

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
          icon: ThemeIcon,
        },
        {
          id: 'dark',
          label: t('account.settings.theme.options.dark'),
          icon: DarkThemeIcon,
        },
        {
          id: 'light',
          label: t('account.settings.theme.options.light'),
          icon: LightThemeIcon,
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
      choices: LOCALE_OPTIONS.map(({ value, label }) => ({
        id: value,
        label,
        icon: LanguageIcon,
      })),
      current: currentLanguage.value,
      choose: (id) => isSupportedLocale(id) && setLanguage(id),
    }),
  );

  const personalization = computed(() =>
    choiceView({
      title: t('account.settings.personalization.label'),
      placeholder: t('search.placeholders.personalization'),
      choices: personalized.options.value.map(({ value, label, icon }) => ({
        id: value,
        label,
        icon,
      })),
      current: personalized.chosen.value,
      choose: (id) => {
        personalized.chosen.value = id;
      },
    }),
  );

  return { add, group, theme, language, personalization };
}
