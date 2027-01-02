import { createRouter, createWebHistory } from 'vue-router';
import type {
  RouteLocationNormalized,
  RouteLocationRaw,
  RouteRecordRaw,
} from 'vue-router';
import { useSession } from '@/modules/auth/composables/useSession';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useLoadingBar } from '@/shell/composables/useLoadingBar';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { currentUserQuery } from '@/modules/account/utils/accountQueries';
import i18n, { initialLocaleReady, loadLocale, showPageIn } from '@/i18n';
import { useInvite } from '@/modules/groups/composables/useInvite';
import { useJoinRequestActions } from '@/modules/groups/composables/useJoinRequestActions';
import { useOwnJoinRequests } from '@/modules/groups/composables/useOwnJoinRequests';
import {
  consumePendingInvite,
  inviteRoute,
} from '@/modules/groups/utils/invites';
import { membersOnlyRoute } from '@/modules/groups/utils/routes';
import {
  contentRoute,
  followedShare,
  sharePageRoute,
} from '@/modules/shares/utils/routes';
import { useToast } from '@/common/composables/useToast';
import {
  consumeLoginReturn,
  saveLoginReturn,
} from '@/modules/auth/utils/loginReturn';
import { accessStatusQuery } from '@/modules/auth/utils/sessionQueries';
import { startSignIn } from '@/modules/auth/utils/signIn';
import { isNativeApp } from '@/api/platform';
import { trackSystemNavigationTransitions } from '@/common/composables/useSystemNavigationTransition';
import { pageTitle } from '@/shell/utils/pageTitle';
import { queryClient } from '@/api/queryClient';

const toast = useToast();

const AppLayout = () => import('@/shell/pages/AppLayout.vue');
const AppSimpleLayout = () => import('@/shell/pages/AppSimpleLayout.vue');
const AuthLayout = () => import('@/modules/auth/pages/AuthLayout.vue');
const AuthStartPage = () => import('@/modules/auth/pages/AuthStartPage.vue');

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    redirect: { name: 'groups' },
  },
  // Signing in and up happens at the auth client. The routes stay, so every
  // page that sends a visitor there names them as before. The web app
  // leaves as soon as one is entered; the native apps offer both choices,
  // since the system browser can be closed without signing in, and open the
  // sign-up by themselves.
  {
    path: '/login',
    component: AuthLayout,
    children: [
      {
        path: '',
        name: 'login',
        component: AuthStartPage,
        meta: { title: 'auth.sign_in.title', access: 'guest' },
        beforeEnter: () => {
          if (!isNativeApp) void startSignIn();
        },
      },
    ],
  },
  {
    path: '/register',
    component: AuthLayout,
    children: [
      {
        path: '',
        name: 'register',
        component: AuthStartPage,
        meta: { title: 'auth.sign_up.title', access: 'guest' },
        beforeEnter: () => {
          if (!isNativeApp) void startSignIn({ signUp: true });
        },
      },
    ],
  },
  // Where the native apps are opened after signing in, the debug build on
  // its own link. A browser without the app opens it as a page; the code it
  // carries is only the app's and is dropped from the address.
  {
    path: '/app/callback',
    alias: '/app/debug/callback',
    redirect: () => ({ name: 'groups', query: {} }),
  },
  {
    path: '/maintenance',
    component: AuthLayout,
    children: [
      {
        path: '',
        name: 'maintenance',
        component: () => import('@/modules/auth/pages/AuthMaintenancePage.vue'),
        meta: { title: 'auth.maintenance.title', access: 'public' },
        // Only reachable while the platform is shut down.
        beforeEnter: async () => {
          const status = await queryClient
            .fetchQuery(accessStatusQuery())
            .catch(() => undefined);
          return status?.shutdown || { name: 'login', replace: true };
        },
      },
    ],
  },

  {
    path: '/',
    component: AppLayout,
    children: [
      {
        path: 'groups',
        name: 'groups',
        component: () => import('@/modules/groups/pages/GroupListPage.vue'),
        meta: {
          title: 'groups.list.title',
          headerTitle: 'groups.list.title',
        },
      },

      {
        path: 'groups/:groupId',
        component: () => import('@/modules/groups/pages/GroupLayout.vue'),
        children: [
          {
            path: '',
            redirect: { name: 'group-home' },
          },
          {
            path: 'home',
            name: 'group-home',
            component: () => import('@/modules/home/pages/HomePage.vue'),
            props: true,
            meta: { title: 'home.title', ownHeading: true },
          },
          // Home was called overview, and dashboard before that; bookmarks and
          // shared links still carry those addresses.
          {
            path: 'overview',
            redirect: { name: 'group-home' },
          },
          {
            path: 'dashboard',
            redirect: { name: 'group-home' },
          },
          {
            path: 'tasks',
            component: () => import('@/modules/tasks/pages/TaskLayout.vue'),
            meta: {
              title: 'tasks.list.title',
              headerTitle: 'tasks.list.title',
              fullWidth: true,
              edgeToEdge: true,
              restoresScroll: true,
              // An opened task keeps the tasks entry of the navigation active.
              navItem: 'group-tasks',
            },
            children: [
              {
                path: '',
                name: 'group-tasks',
                component: () =>
                  import('@/modules/tasks/pages/TaskListPage.vue'),
                // Links shared before tasks had a page of their own pointed
                // into the list.
                beforeEnter: (to) =>
                  typeof to.query.highlightedTask === 'string'
                    ? {
                        name: 'group-task',
                        params: {
                          groupId: to.params.groupId,
                          taskId: to.query.highlightedTask,
                        },
                        replace: true,
                      }
                    : true,
              },
              {
                path: ':taskId',
                name: 'group-task',
                component: () =>
                  import('@/modules/tasks/pages/TaskDetailPage.vue'),
                meta: { headerBackdrop: 'phone' },
              },
            ],
          },
          {
            path: 'schedule',
            component: () =>
              import('@/modules/schedule/pages/ScheduleLayout.vue'),
            meta: {
              title: 'schedule.title',
              headerTitle: 'schedule.title',
              fullWidth: true,
              edgeToEdge: true,
              restoresScroll: true,
              headerBackdrop: true,
              // An opened lesson keeps the schedule entry of the navigation active.
              navItem: 'group-schedule',
            },
            children: [
              {
                path: '',
                name: 'group-schedule',
                component: () =>
                  import('@/modules/schedule/pages/SchedulePage.vue'),
              },
              // Opens over the schedule, but on an address of its own.
              {
                path: '/groups/:groupId/recap',
                name: 'group-recap',
                component: () => import('@/modules/recap/pages/RecapPage.vue'),
                meta: { title: 'recap.title', ownHeading: true },
              },
              {
                path: ':date/:lessonId',
                name: 'group-schedule-lesson',
                component: () =>
                  import('@/modules/schedule/pages/ScheduleLessonPage.vue'),
                meta: { ownHeading: true },
              },
            ],
          },
          {
            path: 'schedule/setup',
            name: 'group-schedule-setup',
            component: () =>
              import('@/modules/groups/pages/GroupScheduleSetupPage.vue'),
            meta: {
              title: 'schedule.setup.title',
              ownHeading: true,
              fullWidth: true,
              navItem: 'group-schedule',
            },
          },
          {
            path: 'notes',
            component: () => import('@/modules/notes/pages/NoteLayout.vue'),
            meta: {
              title: 'notes.library.title',
              headerTitle: 'notes.library.title',
              restoresScroll: true,
              // A shelf or an opened note keeps the notes entry of the
              // navigation active.
              navItem: 'group-notes',
            },
            children: [
              {
                path: '',
                name: 'group-notes',
                component: () =>
                  import('@/modules/notes/pages/NoteLibraryPage.vue'),
              },
              {
                path: 'shelves/:shelfKey',
                name: 'group-note-shelf',
                component: () =>
                  import('@/modules/notes/pages/NoteShelfPage.vue'),
                meta: {
                  ownHeading: true,
                  fullWidth: true,
                  edgeToEdge: true,
                  headerBackdrop: true,
                },
              },
              {
                path: ':noteId',
                name: 'group-note',
                component: () =>
                  import('@/modules/notes/pages/NoteDetailPage.vue'),
                // The page caps its own content, so files can be dropped
                // across the whole view beside it.
                meta: {
                  fullWidth: true,
                  edgeToEdge: true,
                  headerBackdrop: true,
                },
              },
            ],
          },
          {
            path: 'settings/:tab?/:subTab?',
            name: 'group-admin',
            component: () =>
              import('@/modules/groups/pages/GroupSettingsPage.vue'),
            meta: {
              title: 'groups.settings.title',
              fullWidth: true,
            },
          },
          {
            path: 'setup',
            name: 'group-course-setup',
            component: () =>
              import('@/modules/courses/pages/CourseSetupPage.vue'),
            meta: { title: 'courses.setup.title', fullWidth: true },
          },
        ],
      },

      {
        path: 'account/:tab?/:subTab?',
        name: 'account-settings',
        component: () =>
          import('@/modules/account/pages/AccountSettingsPage.vue'),
        meta: { title: 'account.settings.title', fullWidth: true },
      },
    ],
  },

  {
    path: '/admin',
    component: AppLayout,
    meta: {
      requiresSuperAdmin: true,
      // These pages exist in English only.
      locale: 'en',
      fullWidth: true,
    },
    children: [
      {
        path: '',
        component: () => import('@/modules/admin/pages/AdminLayout.vue'),
        children: [
          { path: '', redirect: { name: 'admin-overview' } },
          {
            path: 'overview',
            name: 'admin-overview',
            component: () =>
              import('@/modules/admin/pages/AdminOverviewPage.vue'),
            meta: { adminPage: 'overview' },
          },
          {
            path: 'reports',
            name: 'admin-reports',
            component: () =>
              import('@/modules/admin/pages/AdminReportsPage.vue'),
            meta: { adminPage: 'reports' },
          },
          {
            path: 'users',
            name: 'admin-users',
            component: () => import('@/modules/admin/pages/AdminUsersPage.vue'),
            meta: { adminPage: 'users' },
          },
          {
            path: 'users/:userId',
            name: 'admin-user',
            component: () => import('@/modules/admin/pages/AdminUserPage.vue'),
            props: true,
            meta: { adminPage: 'users' },
          },
          {
            path: 'groups',
            name: 'admin-groups',
            component: () =>
              import('@/modules/admin/pages/AdminGroupsPage.vue'),
            meta: { adminPage: 'groups' },
          },
          {
            // Not `:groupId`, which the router treats as opening the group itself.
            path: 'groups/:adminGroupId',
            name: 'admin-group',
            component: () => import('@/modules/admin/pages/AdminGroupPage.vue'),
            props: (route) => ({ groupId: route.params.adminGroupId }),
            meta: { adminPage: 'groups' },
          },
          {
            path: 'log',
            name: 'admin-log',
            component: () => import('@/modules/admin/pages/AdminLogPage.vue'),
            meta: { adminPage: 'log' },
          },
          {
            path: 'analytics',
            name: 'admin-analytics',
            component: () =>
              import('@/modules/admin/pages/AdminAnalyticsPage.vue'),
            meta: { adminPage: 'analytics' },
          },
          {
            path: 'security',
            name: 'admin-security',
            component: () =>
              import('@/modules/admin/pages/AdminSecurityPage.vue'),
            meta: { adminPage: 'security' },
          },
          {
            path: 'server',
            name: 'admin-server',
            component: () =>
              import('@/modules/admin/pages/AdminServerPage.vue'),
            meta: { adminPage: 'server' },
          },
          {
            path: 'databases',
            name: 'admin-databases',
            component: () =>
              import('@/modules/admin/pages/AdminDatabasesPage.vue'),
            meta: { adminPage: 'databases' },
          },
          {
            path: 'jobs',
            name: 'admin-jobs',
            component: () => import('@/modules/admin/pages/AdminJobsPage.vue'),
            meta: { adminPage: 'jobs' },
          },
          {
            path: 'emails',
            name: 'admin-emails',
            component: () =>
              import('@/modules/admin/pages/AdminEmailsPage.vue'),
            meta: { adminPage: 'emails' },
          },
          {
            path: 'announcements',
            name: 'admin-announcements',
            component: () =>
              import('@/modules/admin/pages/AdminAnnouncementsPage.vue'),
            meta: { adminPage: 'announcements' },
          },
          {
            path: 'access',
            name: 'admin-access',
            component: () =>
              import('@/modules/admin/pages/AdminAccessPage.vue'),
            meta: { adminPage: 'access' },
          },
          {
            // What a phone's tab bar has no room for.
            path: 'more',
            name: 'admin-more',
            component: () => import('@/modules/admin/pages/AdminMorePage.vue'),
            meta: {
              title: 'groups.roles.superadmin',
              headerTitle: 'groups.roles.superadmin',
            },
          },
        ],
      },
    ],
  },

  {
    path: '/invite/:token',
    component: AppSimpleLayout,
    children: [
      {
        path: '',
        name: 'group-invite',
        component: () => import('@/modules/groups/pages/GroupInvitePage.vue'),
        props: true,
        meta: { title: 'groups.join.title', access: 'public' },
      },
    ],
  },

  {
    path: '/invite/request/:token',
    component: AppSimpleLayout,
    children: [
      {
        path: '',
        name: 'group-join-request',
        component: () =>
          import('@/modules/groups/pages/GroupJoinRequestPage.vue'),
        props: true,
        meta: { title: 'groups.join_request.others.title', access: 'public' },
      },
    ],
  },

  {
    // Only by name, see `sharePageRoute`: the address is that of the task or
    // note itself. Not `:groupId`, which the router treats as opening the
    // group itself.
    path: '/groups/:sharedGroupId/:section(tasks|notes)/:contentId',
    component: AppSimpleLayout,
    children: [
      {
        path: '',
        name: 'share',
        component: () => import('@/modules/shares/pages/SharePage.vue'),
        props: ({ params, query }) => ({
          token: query.share,
          groupId: params.sharedGroupId,
          target: {
            kind: params.section === 'tasks' ? 'task' : 'note',
            id: params.contentId,
          },
        }),
        meta: { title: 'shares.title', access: 'public' },
      },
    ],
  },

  {
    path: '/:pathMatch(.*)*',
    component: AppLayout,
    children: [
      {
        path: '',
        name: 'not-found',
        component: () => import('@/shell/pages/AppNotFoundPage.vue'),
        meta: { title: 'shell.not_found.title' },
      },
    ],
  },

  {
    // Only by name, see `membersOnlyRoute`: any other address is not found.
    path: '/:path(.*)*',
    component: AppLayout,
    children: [
      {
        path: '',
        name: 'group-members-only',
        component: () =>
          import('@/modules/groups/pages/GroupMembersOnlyPage.vue'),
        meta: { title: 'groups.members_only.title' },
      },
    ],
  },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (to.meta.restoresScroll) return false;
    if (savedPosition) return savedPosition;
    // Switching tabs within a page keeps the tabs where they are on screen.
    const samePage =
      to.name === from.name && to.params.groupId === from.params.groupId;
    return samePage ? false : { top: 0 };
  },
});

const { start, finish } = useLoadingBar();
const { isLoggedIn, isAuthReady, isApiUnreachable, initAuth } = useSession();
const { homeRoute, groupAccess, showGroup, findGroup } = useGroups();
const { acceptInvite } = useInvite();
const { joinAsAllowed } = useJoinRequestActions();
const { takeConfirmedRequest } = useOwnJoinRequests();

/**
 * Group pages a member with a pending course setup may still open: the setup
 * itself, and those where an admin adding the group's first courses must not
 * be sent away before they are done, the settings and the group's own setup.
 */
const OPEN_DURING_COURSE_SETUP = new Set([
  'group-course-setup',
  'group-admin',
  'group-schedule-setup',
]);

/** Says in the course setup why a click led nowhere; gone once it is left. */
let setupNotice: number | undefined;

const CHUNK_RELOAD_KEY = 'olauda:chunk-reload';
const CHUNK_RELOAD_COOLDOWN_MS = 10_000;

function isChunkLoadError(error: unknown): boolean {
  return (
    error instanceof Error &&
    /dynamically imported module|Importing a module script failed|Unable to preload CSS/i.test(
      error.message,
    )
  );
}

/**
 * A deploy replaced the chunks this tab still references, so the page is
 * reloaded on the new build. Only once within the cooldown: a deploy that is
 * itself broken must not reload the tab forever.
 */
function reloadOnNewBuild(path: string): void {
  try {
    const lastReload = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY));
    if (Date.now() - lastReload < CHUNK_RELOAD_COOLDOWN_MS) return;
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
  } catch {
    return;
  }
  window.location.assign(path);
}

/**
 * Joins the group of an invite the user confirmed before signing in, so they
 * don't confirm it twice. When joining doesn't work, the invite page says why
 * or offers to try again.
 */
async function joinPendingInvite(
  token: string,
  to: RouteLocationNormalized,
): Promise<RouteLocationRaw | undefined> {
  const result = await acceptInvite(token);
  if (!result.ok) {
    if (result.error) toast.error(result.error);
    if (to.name === 'group-invite' && to.params.token === token) {
      return undefined;
    }
    return { ...inviteRoute(token), replace: true };
  }
  if (result.alreadyMember) {
    toast(i18n.global.t('groups.notices.already_member'));
  }
  // The guard sends a member who still has courses to pick to the setup.
  return {
    name: 'group-home',
    params: { groupId: result.groupId },
    replace: true,
  };
}

/** Starts downloading matched lazy route chunks while auth resolves. */
function preloadMatchedComponents(to: RouteLocationNormalized): void {
  for (const record of to.matched) {
    for (const component of Object.values(record.components ?? {})) {
      if (typeof component === 'function') {
        void Promise.resolve((component as () => Promise<unknown>)()).catch(
          () => {},
        );
      }
    }
  }
}

router.beforeEach(async (to, from) => {
  if (to.path !== from.path) start();

  // The messages, matched route chunks, and (for private pages) profile load
  // alongside the session instead of queueing behind `/groups/status`.
  if (!isAuthReady.value) {
    preloadMatchedComponents(to);
    if (!to.meta.access) {
      void queryClient.prefetchQuery(currentUserQuery());
    }
    await Promise.all([initAuth(), initialLocaleReady]);
  }

  // The app shows the unreachable notice instead of any page; redirecting to
  // the login page would tell a signed-in user they had been signed out.
  if (isApiUnreachable.value) {
    finish();
    return true;
  }

  const share = followedShare(to);
  if (share && !isLoggedIn.value) {
    finish();
    return sharePageRoute(share);
  }

  if (!to.meta.access && !isLoggedIn.value) {
    finish();
    // The start page is home, which after sign-in is the user's own group.
    if (to.name !== 'groups') saveLoginReturn(to.fullPath);
    return { name: 'login', replace: true };
  }

  // Resume an invite that was opened before signing in, regardless of which
  // auth flow (password, MFA, OAuth, registration) brought the user back. When
  // returning straight to an invite URL, only auto-join if this is the link
  // the user already confirmed before leaving for auth.
  if (isLoggedIn.value) {
    const pendingInvite =
      to.name === 'group-invite'
        ? consumePendingInvite(
            typeof to.params.token === 'string' ? to.params.token : '',
          )
        : consumePendingInvite();
    if (pendingInvite) {
      const redirect = await joinPendingInvite(pendingInvite, to);
      if (redirect) {
        finish();
        return redirect;
      }
    }

    // Likewise for whoever was allowed to join and had to sign up first.
    const allowed = takeConfirmedRequest();
    if (allowed) {
      const result = await joinAsAllowed(allowed.token);
      if (result.ok) {
        finish();
        const opens =
          share?.groupId === result.groupId
            ? contentRoute(share.groupId, share.target)
            : result.opens;
        return { ...opens, replace: true };
      }
      if (result.error) toast.error(result.error);
    }

    if (share) {
      const isMember = (await groupAccess(share.groupId)) === 'granted';
      finish();
      return isMember
        ? contentRoute(share.groupId, share.target)
        : sharePageRoute(share);
    }
  }

  if (to.meta.access === 'guest' && isLoggedIn.value) {
    finish();
    const returnPath = consumeLoginReturn();
    const target = returnPath ? router.resolve(returnPath) : homeRoute.value;
    return { ...target, replace: true };
  }

  const userStore = useUserStore();
  if (isLoggedIn.value && !to.meta.access && !userStore.user) {
    await userStore.ensureUser();
  }

  if (to.meta.requiresSuperAdmin && !userStore.isSuperadmin) {
    finish();
    return { name: 'groups', replace: true };
  }

  if (to.meta.locale) await loadLocale(to.meta.locale);
  const title = pageTitle(to.meta);
  document.title = title ? `${title} | Olauda` : 'Olauda';

  const routeGroupId = to.params.groupId;
  if (typeof routeGroupId === 'string') {
    const access = await groupAccess(routeGroupId);
    if (access !== 'granted') {
      finish();
      return access === 'denied'
        ? membersOnlyRoute(to)
        : { name: 'groups', replace: true };
    }

    const group = findGroup(routeGroupId);
    // A banned group's layout tells its members so.
    if (group?.banned && !userStore.isSuperadmin) return;

    if (
      group?.courseSetup === 'pending' &&
      !OPEN_DURING_COURSE_SETUP.has(to.name as string)
    ) {
      const isThere =
        from.name === 'group-course-setup' &&
        from.params.groupId === routeGroupId;
      if (isThere) {
        if (setupNotice) toast.dismiss(setupNotice);
        setupNotice = toast(i18n.global.t('courses.notices.choose_first'));
      }
      finish();
      return {
        name: 'group-course-setup',
        params: { groupId: routeGroupId },
        query: {
          // Such as the shared task that brought them here.
          ...(to.name !== 'group-home' && { returnTo: to.fullPath }),
          // The step on screen stays.
          ...(isThere && from.query.step && { step: from.query.step }),
        },
        replace: true,
      };
    }
  }
});

trackSystemNavigationTransitions(router);

// A navigation that throws never reaches afterEach.
router.onError((error, to) => {
  finish();
  if (isChunkLoadError(error)) reloadOnNewBuild(to.fullPath);
});

router.afterEach((to, from, failure) => {
  if (!failure) {
    showPageIn(to.meta.locale ?? null);
    // The app's first page has none before it, so an error found on the way
    // there is about that page.
    if (from.matched.length > 0 && to.path !== from.path) toast.expireErrors();
    if (setupNotice && to.name !== 'group-course-setup') {
      toast.dismiss(setupNotice);
    }
    const groupId = to.params.groupId;
    showGroup(typeof groupId === 'string' ? groupId : null);
  }
  finish();
});

export default router;
