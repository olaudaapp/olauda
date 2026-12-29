import {
  Bell,
  Blocks,
  Cog,
  Contrast,
  Home,
  KeyRound,
  Link2,
  ListTodo,
  MonitorSmartphone,
  Shield,
  ShieldCheck,
  UserRound,
} from '@lucide/vue';
import { isNativeApp } from '@/api/platform';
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
  icon: Cog,
};
const NOTIFICATIONS: SettingsPage = {
  tab: 'notifications',
  label: 'account.settings.notifications.title',
  icon: Bell,
};

export const SECURITY_SETTINGS_PAGES: readonly (SettingsPage & {
  subTab: SecuritySettingsPage;
})[] = [
  {
    tab: 'security',
    subTab: 'password',
    label: 'account.password.title',
    icon: KeyRound,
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
    icon: ShieldCheck,
  },
  {
    tab: 'security',
    subTab: 'connected-accounts',
    label: 'account.connected_accounts.title',
    icon: Link2,
  },
  {
    tab: 'security',
    subTab: 'ai-assistants',
    label: 'account.ai_assistants.title',
    icon: Blocks,
  },
  {
    tab: 'security',
    subTab: 'sessions',
    label: 'account.sessions.title',
    icon: MonitorSmartphone,
  },
];

export const ACCOUNT_SETTINGS_PAGES: readonly SettingsPage[] = [
  // Holds only the language, which the native apps take from the device.
  ...(languageFollowsDevice ? [] : [GENERAL]),
  {
    tab: 'appearance',
    label: 'account.settings.appearance.title',
    icon: Contrast,
  },
  // Only the native apps notify.
  ...(isNativeApp ? [NOTIFICATIONS] : []),
  { tab: 'home', label: 'account.settings.home.title', icon: Home },
  { tab: 'tasks', label: 'account.settings.tasks.title', icon: ListTodo },
  {
    tab: 'security',
    label: 'account.settings.security.title',
    description: 'account.settings.security.description',
    icon: Shield,
  },
  ...SECURITY_SETTINGS_PAGES,
  {
    tab: 'account',
    label: 'account.settings.account.title',
    description: 'account.settings.account.description',
    icon: UserRound,
  },
];
