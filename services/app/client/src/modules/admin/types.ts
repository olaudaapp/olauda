import type {
  AdminAccessControlsDto,
  AdminGroupDto,
  AdminMemberDto,
  AdminSystemAnnouncementDto,
  AdminUserDetailsDto,
  AdminUserDto,
  AttentionItemDto,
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
  StatsDto,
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

export type SortOrder = 'asc' | 'desc';

/** A column of the table of all users or groups. */
export interface DirectoryColumn<Sort extends string> {
  label: string;
  /** In rem, and the same for as long as the table shows. */
  width: number;
  /** What clicking its header sorts by. */
  sort?: Sort;
  /** Holds numbers, which are compared at their end. */
  numeric?: boolean;
}

/** A choice of what a list shows or in which order. */
export interface ListFilter {
  /** The parameter it sets. */
  key: string;
  label: string;
  value: string;
  /** The first one changes nothing. */
  options: { value: string; label: string }[];
}

/** The rows of a list from an offset on, with how many match in all. */
export interface ListWindow<T> {
  items: T[];
  total: number;
}

/** Something a superadmin should look at. */
export type AttentionItem = AttentionItemDto;
export type Concern = AttentionItem['concern'];

/** A scheduled background job (a cleanup, the asset sweep or the backup) with
 * the rows it should already have removed. */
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

/** How many there are of what matters, and what waits for a decision. */
export type AdminStats = StatsDto;

export type DailyActivity = DailyActivityDto;

/** Users per hour of the week, in German local time, summed over `weeks`. */
export type WeeklyRhythm = WeeklyRhythmDto;

export type DailyMetric = Exclude<keyof DailyActivity, 'day'>;

/** Emails Resend sent per UTC day over the daily activity's days, and how
 * many failed to arrive; emails still on their way count as neither. */
export type EmailActivity = EmailActivityDto;

/** Emails used in the current month of the Resend plan. */
export type EmailQuota = EmailQuotaDto;

/** The server's load over a window: CPU and network as Hetzner measures them,
 * which may fail on its own, memory as the server samples it, and its disk now. */
export type ServerMetrics = ServerMetricsDto;

export type MetricsRange =
  operations['get_server_metrics']['parameters']['query']['range'];

export type AdminUserListQuery = NonNullable<
  operations['list_admin_users']['parameters']['query']
>;

export type UserStatusFilter = NonNullable<AdminUserListQuery['status']>;

export type UserSort = NonNullable<AdminUserListQuery['sort']>;

export type AdminUser = AdminUserDto;

/** An account with how it signs in, as its page shows it. */
export type AdminUserDetails = AdminUserDetailsDto;

/** Someone in a group, with their account's address. */
export type AdminMember = AdminMemberDto;

export type AdminMembership = UserMembershipDto;

export type AdminReport = ReportDto;

/** Which reports a list shows: their status, and whether people filed them or
 * automatic screening did, or both without a source. */
export type ReportListQuery = NonNullable<
  operations['get_reports']['parameters']['query']
>;

export type ReportSource = NonNullable<ReportListQuery['source']>;

export type { ReportAction, ReportStatus } from '@/api/schema';

export type AdminGroupListQuery = NonNullable<
  operations['list_admin_groups']['parameters']['query']
>;

export type GroupTypeFilter = NonNullable<AdminGroupListQuery['type']>;

export type GroupStatusFilter = NonNullable<AdminGroupListQuery['status']>;

export type GroupSort = NonNullable<AdminGroupListQuery['sort']>;

export type AdminGroup = AdminGroupDto;

/** A platform announcement that runs or is scheduled; ended ones are gone. */
export type AdminSystemAnnouncement = AdminSystemAnnouncementDto;

/** Omitting `startsAt` publishes right away; omitting `endsAt` never ends. */
export type SaveSystemAnnouncementRequest = SaveSystemAnnouncementDto;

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
