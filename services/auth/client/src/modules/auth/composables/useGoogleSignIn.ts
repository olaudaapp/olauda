import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import api, { unwrap } from '@/api/client';
import { useToast } from '@/common/composables/useToast';
import i18n from '@/i18n';
import { authErrorMessage } from '@/modules/auth/utils/authErrors';
import {
  authorizationRequest,
  continueAuthorization,
} from '@/modules/auth/utils/authorization';

const showSignUpModal = ref(false);

type ActionResult = { ok: true } | { ok: false; error: string };

/**
 * The reasons a Google sign-in comes back with that the user can act on.
 * Any other reason is a failure on the way and gets the generic message.
 */
const REASON_KEYS: Partial<Record<string, string>> = {
  google_account_taken: 'auth.errors.google_account_taken',
  registration_paused: 'auth.errors.sign_ups_paused',
  network_blocked: 'auth.errors.network_blocked',
};

// The user cancelled on Google's side, which is their choice and no error.
const CANCELLED = 'access_denied';

/** Signing in and up with Google at the auth client. */
export function useGoogleSignIn() {
  const { t } = useI18n();
  const router = useRouter();

  // A full navigation: the server answers with a redirect to Google, and
  // Google's answer comes back to the server, not to this page.
  function initiateGoogleSignIn(): void {
    const request = authorizationRequest();
    window.location.href = request
      ? `/auth/google?request=${encodeURIComponent(request)}`
      : '/auth/google';
  }

  // Stripped through the router: a raw history.replaceState would be undone
  // when the pending initial navigation commits its own URL.
  async function stripResultParams(): Promise<void> {
    await router.isReady();
    const query = { ...router.currentRoute.value.query };
    delete query.auth;
    delete query.reason;
    delete query.request;
    await router.replace({ query });
  }

  /**
   * The server's redirect is a full page load, so the auth client calls this
   * once with the landing URL. A sign-in that needed nothing more went on to
   * the app without coming back here.
   */
  function handleGoogleReturn(): void {
    const params = new URLSearchParams(window.location.search);
    const result = params.get('auth');
    if (!result) return;

    if (result === 'mfa-pending') {
      void router.isReady().then(() => router.replace({ name: 'verify-mfa' }));
      return;
    }

    void stripResultParams();

    switch (result) {
      case 'success':
        continueAuthorization();
        break;

      case 'signup-required':
        showSignUpModal.value = true;
        break;

      case 'error': {
        const reason = params.get('reason');
        if (reason === CANCELLED) break;
        useToast().error(
          t(
            (reason && REASON_KEYS[reason]) ||
              'auth.errors.sign_in_with_google',
          ),
        );
        break;
      }
    }
  }

  // The account is created only here, after the user accepted the terms for
  // the Google identity the callback verified.
  async function signUpWithGoogle(): Promise<ActionResult> {
    try {
      await unwrap(
        api.POST('/auth/google/signup', {
          body: { acceptedTerms: true, language: i18n.global.locale.value },
        }),
      );
      showSignUpModal.value = false;
      return { ok: true };
    } catch (err: unknown) {
      return {
        ok: false,
        error: authErrorMessage(err, t('auth.errors.sign_up')),
      };
    }
  }

  function closeSignUpModal(): void {
    showSignUpModal.value = false;
  }

  return {
    showSignUpModal,
    initiateGoogleSignIn,
    handleGoogleReturn,
    signUpWithGoogle,
    closeSignUpModal,
  };
}
