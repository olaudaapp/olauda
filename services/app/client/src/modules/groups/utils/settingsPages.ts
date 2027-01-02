import {
  AbWeeksIcon,
  AnnouncementIcon,
  BanIcon,
  CalendarAppIcon,
  CourseIcon,
  DayOffIcon,
  GeneralIcon,
  LessonIcon,
  MemberIcon,
  PermissionIcon,
  RegionIcon,
  ScheduleChangeIcon,
  ScheduleIcon,
  SubjectIcon,
  TimeIcon,
} from '@/common/icons';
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
    icon: LessonIcon,
  },
  {
    tab: 'schedule',
    subTab: 'setup',
    label: 'schedule.config.title',
    icon: TimeIcon,
  },
  {
    tab: 'schedule',
    subTab: 'ab-weeks',
    label: 'schedule.ab_weeks.title',
    icon: AbWeeksIcon,
    permission: 'edit_schedule',
  },
  {
    tab: 'schedule',
    subTab: 'changes',
    label: 'schedule.changes.title',
    icon: ScheduleChangeIcon,
  },
  {
    tab: 'schedule',
    subTab: 'days-off',
    label: 'schedule.days_off.title',
    icon: DayOffIcon,
  },
  {
    tab: 'schedule',
    subTab: 'calendar',
    label: 'schedule.calendar_feed.title',
    icon: CalendarAppIcon,
  },
];

export const GROUP_SETTINGS_PAGES: readonly GroupSettingsPage[] = [
  { tab: 'courses', label: 'courses.my_courses.title', icon: CourseIcon },
  { tab: 'general', label: 'groups.settings.general.title', icon: GeneralIcon },
  {
    tab: 'general',
    subTab: 'region',
    label: 'groups.settings.region.title',
    icon: RegionIcon,
  },
  { tab: 'members', label: 'groups.members.title', icon: MemberIcon },
  {
    tab: 'members',
    subTab: 'banned',
    label: 'groups.members.banned.title',
    icon: BanIcon,
    permission: 'moderate_members',
  },
  {
    tab: 'permissions',
    label: 'groups.permissions.title',
    icon: PermissionIcon,
  },
  { tab: 'schedule', label: 'schedule.title', icon: ScheduleIcon },
  ...SCHEDULE_SETTINGS_PAGES,
  { tab: 'subjects', label: 'courses.subject_list.title', icon: SubjectIcon },
  {
    tab: 'announcements',
    label: 'announcements.title',
    icon: AnnouncementIcon,
  },
];

/** The translation key of a page's title in `group`. */
export const settingsPageLabel = (
  { subTab, label }: SettingsPage,
  group: UserGroup | null,
): string =>
  subTab === 'days-off' && group?.scheduleConfig.shortDay
    ? 'schedule.days_off.title_with_short_days'
    : label;
