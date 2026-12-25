import { createRouter, createWebHistory } from 'vue-router';
import type { RouteRecordRaw } from 'vue-router';
import i18n, { initialLocaleReady } from '@/i18n';
import { useToast } from '@/common/composables/useToast';
import {
  appSignInStart,
  authorizationRequest,
} from '@/modules/auth/utils/authorization';

/**
 * The pages of the authorization server's origin: signing in and up, and
 * the account actions the app hands over. Google and Apple send a
 * sign-in's results to `/`, which keeps them in the query for the sign-in to
 * read, and an account action's to its page.
 */
const routes: RouteRecordRaw[] = [
  {
    path: '/',
    component: () => import('@/modules/auth/pages/AuthLayout.vue'),
    children: [
      {
        path: '',
        redirect: (to) => ({ name: 'login', query: to.query }),
      },
      {
        path: 'login',
        name: 'login',
        component: () => import('@/modules/auth/pages/AuthLoginPage.vue'),
        meta: { title: 'auth.sign_in.title' },
      },
      {
        path: 'register',
        name: 'register',
        component: () => import('@/modules/auth/pages/AuthRegisterPage.vue'),
        meta: { title: 'auth.sign_up.title' },
      },
      {
        path: 'verify-mfa',
        name: 'verify-mfa',
        component: () => import('@/modules/auth/pages/AuthMfaPage.vue'),
        meta: { title: 'auth.two_factor.title' },
      },
      {
        path: 'forgot-password',
        name: 'forgot-password',
        component: () =>
          import('@/modules/auth/pages/AuthForgotPasswordPage.vue'),
        meta: { title: 'auth.reset_password.title' },
      },
      // Account actions the app hands over, opened through the link the
      // authorization server gave it (`/auth/account-action?ticket=…`).
      {
        path: 'account/expired',
        name: 'account-action-expired',
        component: () =>
          import('@/modules/account/pages/AccountActionExpiredPage.vue'),
        meta: { title: 'account.expired.title' },
      },
      {
        path: 'account/:action',
        name: 'account-action',
        component: () =>
          import('@/modules/account/pages/AccountActionPage.vue'),
        meta: { title: 'account.security.title' },
      },
      // An AI assistant asks to be connected to the account; the
      // authorization server sends the signed-in browser here.
      {
        path: 'consent',
        name: 'consent',
        component: () => import('@/modules/auth/pages/AuthConsentPage.vue'),
        meta: { title: 'auth.connect_assistant.title' },
      },
      {
        path: 'error',
        name: 'sign-in-error',
        component: () => import('@/modules/auth/pages/AuthErrorPage.vue'),
        meta: { title: 'auth.sign_in_unavailable.title' },
      },
    ],
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: { name: 'login' },
  },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

// The pages that begin a sign-in or sign-up. They exist only for an
// authorization request, so the authorization server decides whether the
// browser is signed in already; the others carry their own state.
const SIGN_IN_ENTRY_ROUTES = new Set(['login', 'register']);

router.beforeEach((to) => {
  if (!SIGN_IN_ENTRY_ROUTES.has(String(to.name))) return true;
  // The landing URL is read before App.vue keeps its request. Google's and
  // Apple's answers name the request they belong to as well.
  if (to.query.request || authorizationRequest()) return true;

  const start = appSignInStart(to.name === 'register');
  if (!start) return true;
  window.location.replace(start);
  return false;
});

router.afterEach((to, from) => {
  if (from.matched.length > 0 && to.path !== from.path) {
    useToast().expireErrors();
  }

  const titleKey = to.meta.title;
  if (!titleKey) {
    document.title = 'Olauda';
    return;
  }
  void initialLocaleReady.then(() => {
    if (router.currentRoute.value.meta.title === titleKey) {
      document.title = `${i18n.global.t(titleKey)} | Olauda`;
    }
  });
});

export default router;
