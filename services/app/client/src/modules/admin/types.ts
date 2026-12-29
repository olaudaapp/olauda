import type { Component } from 'vue';
import type {
  AdminAccessControlsDto,
  AdminGroupDto,
  AdminSystemAnnouncementDto,
  AdminUserDto,
  BackgroundJobDto,
  DailyActivityDto,
  DatabasesDto,
  EmailActivityDto,
  EmailQuotaDto,
  EventLogEntryDto,
  NetworkBlockDto,
  Outcome,
  ReportDto,
  SaveSystemAnnouncementDto,
  SecurityAnomaliesDto,
  ServerMetricsDto,
  UserMembershipDto,
  WeeklyRhythmDto,
  operations,
} from '@/api/schema';

export type {
  AppPlatform,
  EventSource,
  MemberRole,
  MetricPoint,
  SystemAnnouncementStatus,
} from '@/api/schema';

export type AdminTab =
  'overview' | 'analytics' | 'directory' | 'moderation' | 'system';

export type SortOrder = 'asc' | 'desc';

/** A column of the table of all users or groups. */
export interface DirectoryColumn<Sort extends string> {
  label: string;
  /** In rem, and the same for as long as the table shows. */
  width: number;
  /** What clicking its header sorts by. */
  sort?: Sort;
}

/** The rows of a list from an offset on, with how many match in all. */
export interface ListWindow<T> {
  items: T[];
  total: number;
}

/** A scheduled background job (a cleanup, the asset sweep or the backup), named
 * as in `background_job_backlog()`, with the rows it should already have removed. */
export type BackgroundJob = BackgroundJobDto;

export type EventOutcome = Outcome;

/** An entry of the security or the activity log. Security events outlive the
 * accounts and groups they name; the email or group name is there only while
 * those exist. Activity is caused by the account it belongs to and records no
 * outcome, address or group. */
export type EventLogEntry = EventLogEntryDto;

/** The log's filters as the API takes them; the cursor is the page's own. */
export type EventLogQuery = Omit<
  NonNullable<operations['get_events']['parameters']['query']>,
  'cursor'
>;

export type DailyActivity = DailyActivityDto;

/** Users per hour of the week, in German local time, summed over `weeks`. */
export type WeeklyRhythm = WeeklyRhythmDto;

export type DailyMetric = Exclude<keyof DailyActivity, 'day'>;

/** Emails Resend sent per UTC day over the daily activity's days, and how
 * many failed to arrive; emails still on their way count as neither. */
export type EmailActivity = EmailActivityDto;

/** Emails used in the current month of the Resend plan. */
export type EmailQuota = EmailQuotaDto;

/** The server's load over a window: CPU and network as Hetzner measures them, memory as the server samples it. */
export type ServerMetrics = ServerMetricsDto;

export type MetricsRange =
  operations['get_server_metrics']['parameters']['query']['range'];

export type AdminUserListQuery = NonNullable<
  operations['list_admin_users']['parameters']['query']
>;

export type UserStatusFilter = NonNullable<AdminUserListQuery['status']>;

export type UserSort = NonNullable<AdminUserListQuery['sort']>;

export type AdminUser = AdminUserDto;

export type AdminMembership = UserMembershipDto;

export type AdminReport = ReportDto;

/** Which reports a list shows: their status, and whether members filed them
 * or automatic screening did. */
export type ReportListQuery = Required<
  NonNullable<operations['get_reports']['parameters']['query']>
>;

export type { ReportAction, ReportStatus } from '@/api/schema';

export type AdminGroupListQuery = NonNullable<
  operations['list_admin_groups']['parameters']['query']
>;

export type GroupTypeFilter = NonNullable<AdminGroupListQuery['type']>;

export type GroupSort = NonNullable<AdminGroupListQuery['sort']>;

export type AdminGroup = AdminGroupDto;

/** A platform announcement that runs or is scheduled; ended ones are gone. */
export type AdminSystemAnnouncement = AdminSystemAnnouncementDto;

/** Omitting `startsAt` publishes right away; omitting `endsAt` never ends. */
export type SaveSystemAnnouncementRequest = SaveSystemAnnouncementDto;

/** A page of a superadmin tab, as the tab's own navigation lists it. */
export interface AdminSection {
  /** The page's route name. */
  name: string;
  label: string;
  icon: Component;
  /** What waits there, such as open reports; nothing shows at zero. */
  count?: number;
  /** Whether the count is a fault rather than the usual work. */
  urgent?: boolean;
}

/** Sections that belong together, under a heading if the tab has several. */
export interface AdminSectionGroup {
  id: string;
  label?: string;
  sections: AdminSection[];
}

export interface AdminNavItem {
  id: AdminTab;
  name: string;
  label: string;
}

/** Failed sign-ins of a recent window, the networks they came from and the
 * accounts they were aimed at. */
export type SecurityAnomalies = SecurityAnomaliesDto;

export type AnomalyRange =
  operations['get_security_anomalies']['parameters']['query']['range'];

/** A network that may not sign in or up; without `expiresAt` until lifted. */
export type NetworkBlock = NetworkBlockDto;

export type { BlockDuration } from '@/api/schema';

/** The API's database and the authorization server's. */
export type Databases = DatabasesDto;

export type DatabaseStats = DatabasesDto['app'];

/** The platform-wide switches and app minimums, as superadmins manage them. */
export type AccessControls = AdminAccessControlsDto;

export type AccessControlSwitch = 'registrationPaused' | 'shutdown';

/** A point in the viewport, e.g. where a chart's tooltip points. */
export interface ViewportPoint {
  x: number;
  y: number;
}
