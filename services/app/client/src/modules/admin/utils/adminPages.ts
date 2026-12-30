import type { Component } from 'vue';
import {
  ChartLine,
  Database,
  DoorOpen,
  Flag,
  Gauge,
  Layers,
  Mail,
  Megaphone,
  ScrollText,
  Server,
  ShieldAlert,
  Timer,
  UsersRound,
} from '@lucide/vue';

export type AdminPageId =
  | 'overview'
  | 'reports'
  | 'users'
  | 'groups'
  | 'log'
  | 'analytics'
  | 'security'
  | 'server'
  | 'databases'
  | 'jobs'
  | 'emails'
  | 'announcements'
  | 'access';

export interface AdminPage {
  /** The name of its route. */
  route: string;
  label: string;
  /** What it is for, as the search says. */
  description: string;
  icon: Component;
}

/** Every superadmin page, for the navigation, the titles and the search alike. */
export const ADMIN_PAGES: Record<AdminPageId, AdminPage> = {
  overview: {
    route: 'admin-overview',
    label: 'Overview',
    description: 'What needs attention and how the platform is doing',
    icon: Gauge,
  },
  reports: {
    route: 'admin-reports',
    label: 'Reports',
    description: 'Content people reported and files screening flagged',
    icon: Flag,
  },
  users: {
    route: 'admin-users',
    label: 'Users',
    description: 'Every account, with its groups and devices',
    icon: UsersRound,
  },
  groups: {
    route: 'admin-groups',
    label: 'Groups',
    description: 'Every group and its members',
    icon: Layers,
  },
  log: {
    route: 'admin-log',
    label: 'Log',
    description: 'Security events and activity',
    icon: ScrollText,
  },
  analytics: {
    route: 'admin-analytics',
    label: 'Analytics',
    description: 'How much the app is used, when and on what',
    icon: ChartLine,
  },
  security: {
    route: 'admin-security',
    label: 'Security',
    description: 'Failed sign-ins and blocked networks',
    icon: ShieldAlert,
  },
  server: {
    route: 'admin-server',
    label: 'Server',
    description: 'CPU, memory, disk, and network',
    icon: Server,
  },
  databases: {
    route: 'admin-databases',
    label: 'Databases',
    description: 'Size, connections, backups, and queries',
    icon: Database,
  },
  jobs: {
    route: 'admin-jobs',
    label: 'Background Jobs',
    description: 'Cleanups, backups, and whether they keep up',
    icon: Timer,
  },
  emails: {
    route: 'admin-emails',
    label: 'Emails',
    description: 'What was sent and how much of the quota is left',
    icon: Mail,
  },
  announcements: {
    route: 'admin-announcements',
    label: 'Announcements',
    description: 'Messages to every user',
    icon: Megaphone,
  },
  access: {
    route: 'admin-access',
    label: 'Access',
    description: 'Sign-ups, shutdown, and minimum app versions',
    icon: DoorOpen,
  },
};

export interface AdminPageGroup {
  /** Missing for the pages of daily work, which come first. */
  label?: string;
  pages: readonly AdminPageId[];
}

/** The pages as the navigation lists them. */
export const ADMIN_PAGE_GROUPS: readonly AdminPageGroup[] = [
  { pages: ['overview', 'reports', 'users', 'groups', 'log'] },
  {
    label: 'Monitoring',
    pages: ['analytics', 'security', 'server', 'databases', 'jobs', 'emails'],
  },
  { label: 'Controls', pages: ['announcements', 'access'] },
];

/** The pages a phone's tab bar has room for, beside the one that lists the rest. */
export const ADMIN_TAB_PAGES = [
  'overview',
  'reports',
  'users',
  'groups',
] as const satisfies readonly AdminPageId[];
