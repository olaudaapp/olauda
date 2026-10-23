import { createRouter, createWebHistory } from 'vue-router';
import type { RouteRecordRaw } from 'vue-router';
import i18n from '@/i18n';

/**
 * The login UI's pages on the authorization server's origin. Google sends
 * its results to `/`, which keeps them in the query for the login UI to
 * read.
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

router.afterEach((to) => {
  const titleKey = typeof to.meta.title === 'string' ? to.meta.title : null;
  document.title = titleKey ? `${i18n.global.t(titleKey)} | Olauda` : 'Olauda';
});

export default router;
