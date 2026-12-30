import type {
  BannedMemberDto,
  CourseDto,
  CourseSetup as ApiCourseSetup,
  GroupInviteDto,
  GroupMemberDto,
  GroupPermissions,
  GroupSummaryDto,
  GroupType as ApiGroupType,
  HolidayRegionDto,
  MemberRole as ApiMemberRole,
  Permission,
  Role,
  SubjectDto,
  SubstitutionDto,
} from '@/api/schema';
import type { AbWeeks, Lesson, ScheduleConfig } from '@/modules/schedule/types';

export type MemberRole = ApiMemberRole;

/** The roles that can be assigned directly; ownership is only transferred. */
export type AssignableMemberRole = Exclude<MemberRole, 'owner'>;

export type GroupMember = GroupMemberDto;

/** A group the user belongs to, with what they may do in it. */
export type UserGroup = GroupSummaryDto;

export type ScheduleSubstitution = SubstitutionDto;

/** A group's schedule as it is edited and saved: lessons, times and days together. */
export interface ScheduleDraft {
  lessons: Lesson[];
  config: ScheduleConfig;
  /** The weekdays with school, numbered from Monday = 1. */
  schoolDays: readonly number[];
  /**
   * Null without A and B weeks. Empty once they are turned on, until someone
   * says which one a week is.
   */
  abWeeks: AbWeeks | null;
}

/** Where in the week a lesson starts, or where a new one goes. */
export type LessonField = Pick<Lesson, 'day' | 'slot'>;

/** The lesson of a draft being edited, or the field of one still to be named. */
export type LessonFormTarget = LessonField & Partial<Lesson>;

export type AdminCourse = CourseDto;

export type AdminSubject = SubjectDto;

export type GroupInviteLog = GroupInviteDto;

export type BannedMember = BannedMemberDto;

/**
 * A regular group is a class that attends every lesson together. An Abitur
 * group is a whole year: every subject is course-based and each course is
 * scheduled on its own, so two courses of the same subject can run on
 * different days.
 */
export type GroupType = ApiGroupType;

/**
 * Where a group's school is, as OpenHolidays names it. The schedule leaves out
 * the public and school holidays there.
 */
export type HolidayRegion = HolidayRegionDto;

/** Mirrors the server's limit in `common::names`. */
export const GROUP_NAME_MAX_LENGTH = 100;

/**
 * Where a member stands with picking their courses in a group: `pending`
 * keeps them on the setup page, and only `done` personalizes the group.
 */
export type CourseSetup = ApiCourseSetup;

/** Permissions a group can reassign on its permissions page. */
export type ConfigurablePermissionKey = keyof GroupPermissions;

/** `edit_group_configuration` is fixed to admins in every group. */
export type PermissionKey = Permission;

export type GlobalRole = Role;

/** The lowest role a permission needs; superadmins are never a requirement. */
export type PermissionRole = Exclude<GlobalRole, 'superadmin'>;

export type PermissionMatrix = GroupPermissions;
