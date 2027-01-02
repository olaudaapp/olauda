import { isNativeApp } from '@/api/platform';
import {
  AccountIcon,
  AssistantIcon,
  DevicesIcon,
  GeneralIcon,
  HomeIcon,
  LinkIcon,
  NotificationIcon,
  PasswordIcon,
  SecurityIcon,
  TaskIcon,
  ThemeIcon,
  TwoFactorIcon,
} from '@/common/icons';
import type { SettingsPage } from '@/common/types';
import { languageFollowsDevice } from '@/i18n';
import { passkeyIcon } from '@/modules/auth/utils/passkeyIcon';

/** The pages of the security settings, named by the route's `subTab`. */
export type SecuritySettingsPage =
  | 'password'
  | 'passkeys'
  | 'two-factor'
  | 'connected-accounts'
  | 'ai-assistants'
  | 'sessions';

const GENERAL: SettingsPage = {
  tab: 'general',
  label: 'account.settings.general.title',
  icon: GeneralIcon,
};
const NOTIFICATIONS: SettingsPage = {
  tab: 'notifications',
  label: 'account.settings.notifications.title',
  icon: NotificationIcon,
};

export const SECURITY_SETTINGS_PAGES: readonly (SettingsPage & {
  subTab: SecuritySettingsPage;
})[] = [
  {
    tab: 'security',
    subTab: 'password',
    label: 'account.password.title',
    icon: PasswordIcon,
  },
  {
    tab: 'security',
    subTab: 'passkeys',
    label: 'account.passkeys.title',
    icon: passkeyIcon,
  },
  {
    tab: 'security',
    subTab: 'two-factor',
    label: 'account.two_factor.title',
    icon: TwoFactorIcon,
  },
  {
    tab: 'security',
    subTab: 'connected-accounts',
    label: 'account.connected_accounts.title',
    icon: LinkIcon,
  },
  {
    tab: 'security',
    subTab: 'ai-assistants',
    label: 'account.ai_assistants.title',
    icon: AssistantIcon,
  },
  {
    tab: 'security',
    subTab: 'sessions',
    label: 'account.sessions.title',
    icon: DevicesIcon,
  },
];

export const ACCOUNT_SETTINGS_PAGES: readonly SettingsPage[] = [
  // Holds only the language, which the native apps take from the device.
  ...(languageFollowsDevice ? [] : [GENERAL]),
  {
    tab: 'appearance',
    label: 'account.settings.appearance.title',
    icon: ThemeIcon,
  },
  // Only the native apps notify.
  ...(isNativeApp ? [NOTIFICATIONS] : []),
  { tab: 'home', label: 'account.settings.home.title', icon: HomeIcon },
  { tab: 'tasks', label: 'account.settings.tasks.title', icon: TaskIcon },
  {
    tab: 'security',
    label: 'account.settings.security.title',
    description: 'account.settings.security.description',
    icon: SecurityIcon,
  },
  ...SECURITY_SETTINGS_PAGES,
  {
    tab: 'account',
    label: 'account.settings.account.title',
    description: 'account.settings.account.description',
    icon: AccountIcon,
  },
];
