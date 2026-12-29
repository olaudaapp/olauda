import {
  ArrowLeftRight,
  Ban,
  CalendarDays,
  CalendarOff,
  CalendarSync,
  Clock,
  Cog,
  Columns2,
  Globe,
  GraduationCap,
  Key,
  Library,
  Megaphone,
  Table,
  UsersRound,
} from '@lucide/vue';
import type { SettingsPage } from '@/common/types';
import type { PermissionKey, UserGroup } from '@/modules/groups/types';
import type { ScheduleSettingsPage } from './routes';

interface GroupSettingsPage extends SettingsPage {
  /** Only offered to members with it. */
  permission?: PermissionKey;
}

/** The pages below the schedule's settings, which have their own list of them. */
export const SCHEDULE_SETTINGS_PAGES: readonly (GroupSettingsPage & {
  subTab: ScheduleSettingsPage;
})[] = [
  {
    tab: 'schedule',
    subTab: 'lessons',
    label: 'schedule.editor.lessons',
    icon: Table,
  },
  {
    tab: 'schedule',
    subTab: 'setup',
    label: 'schedule.config.title',
    icon: Clock,
  },
  {
    tab: 'schedule',
    subTab: 'ab-weeks',
    label: 'schedule.ab_weeks.title',
    icon: Columns2,
    permission: 'edit_schedule',
  },
  {
    tab: 'schedule',
    subTab: 'changes',
    label: 'schedule.changes.title',
    icon: ArrowLeftRight,
  },
  {
    tab: 'schedule',
    subTab: 'days-off',
    label: 'schedule.days_off.title',
    icon: CalendarOff,
  },
  {
    tab: 'schedule',
    subTab: 'calendar',
    label: 'schedule.calendar_feed.title',
    icon: CalendarSync,
  },
];

export const GROUP_SETTINGS_PAGES: readonly GroupSettingsPage[] = [
  { tab: 'courses', label: 'courses.my_courses.title', icon: GraduationCap },
  { tab: 'general', label: 'groups.settings.general.title', icon: Cog },
  {
    tab: 'general',
    subTab: 'type',
    label: 'groups.settings.type.title',
    icon: GraduationCap,
  },
  {
    tab: 'general',
    subTab: 'region',
    label: 'groups.settings.region.title',
    icon: Globe,
  },
  { tab: 'members', label: 'groups.members.title', icon: UsersRound },
  {
    tab: 'members',
    subTab: 'banned',
    label: 'groups.members.banned.title',
    icon: Ban,
    permission: 'moderate_members',
  },
  { tab: 'permissions', label: 'groups.permissions.title', icon: Key },
  { tab: 'schedule', label: 'schedule.title', icon: CalendarDays },
  ...SCHEDULE_SETTINGS_PAGES,
  { tab: 'subjects', label: 'courses.subject_list.title', icon: Library },
  { tab: 'announcements', label: 'announcements.title', icon: Megaphone },
];

/** The translation key of a page's title in `group`. */
export const settingsPageLabel = (
  { subTab, label }: SettingsPage,
  group: UserGroup | null,
): string =>
  subTab === 'days-off' && group?.scheduleConfig.shortDay
    ? 'schedule.days_off.title_with_short_days'
    : label;
