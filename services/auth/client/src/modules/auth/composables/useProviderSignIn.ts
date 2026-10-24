import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import api, { unwrap } from '@/api/client';
import type { IdentityProvider } from '@/api/schema';
import { useToast } from '@/common/composables/useToast';
import i18n from '@/i18n';
import { authErrorMessage } from '@/modules/auth/utils/authErrors';
import {
  authorizationRequest,
  continueAuthorization,
} from '@/modules/auth/utils/authorization';
import { identityProvider } from '@/modules/auth/utils/providers';

const showSignUpModal = ref(false);
/** The provider whose new user is asked to accept the terms. */
const signUpProvider = ref<IdentityProvider>('google');

type ActionResult = { ok: true } | { ok: false; error: string };

/**
 * The reasons a sign-in with a provider comes back with that the user can
 * act on. Any other reason is a failure on the way and gets the provider's
 * generic message.
 */
const REASON_KEYS: Partial<Record<string, string>> = {
  google_account_taken: 'auth.errors.google_account_taken',
  apple_account_taken: 'auth.errors.apple_account_taken',
  registration_paused: 'auth.errors.sign_ups_paused',
};

const FAILURE_KEYS: Record<IdentityProvider, string> = {
  google: 'auth.errors.sign_in_with_google',
  apple: 'auth.errors.sign_in_with_apple',
};

// The user cancelled at the provider, which is their choice and no error.
const CANCELLED = 'access_denied';

/** Signing in and up with Google or Apple at the auth client. */
export function useProviderSignIn() {
  const { t } = useI18n();
  const router = useRouter();

  // A full navigation: the server answers with a redirect to the provider,
  // and the provider's answer comes back to the server, not to this page.
  function startSignIn(provider: IdentityProvider): void {
    const request = authorizationRequest();
    const start = `/auth/${provider}`;
    window.location.href = request
      ? `${start}?request=${encodeURIComponent(request)}`
      : start;
  }

  // Stripped through the router: a raw history.replaceState would be undone
  // when the pending initial navigation commits its own URL.
  async function stripResultParams(): Promise<void> {
    await router.isReady();
    const query = { ...router.currentRoute.value.query };
    delete query.auth;
    delete query.provider;
    delete query.reason;
    delete query.request;
    await router.replace({ query });
  }

  /**
   * The server's redirect is a full page load, so the auth client calls this
   * once with the landing URL. A sign-in that needed nothing more went on to
   * the app without coming back here.
   */
  function handleProviderReturn(): void {
    const params = new URLSearchParams(window.location.search);
    const result = params.get('auth');
    if (!result) return;

    if (result === 'mfa-pending') {
      void router.isReady().then(() => router.replace({ name: 'verify-mfa' }));
      return;
    }

    void stripResultParams();
    const provider = identityProvider(params.get('provider'));

    switch (result) {
      case 'success':
        continueAuthorization();
        break;

      case 'signup-required':
        if (!provider) break;
        signUpProvider.value = provider;
        showSignUpModal.value = true;
        break;

      case 'error': {
        const reason = params.get('reason');
        if (reason === CANCELLED) break;
        const fallback = provider
          ? FAILURE_KEYS[provider]
          : 'auth.errors.sign_in';
        useToast().error(t((reason && REASON_KEYS[reason]) || fallback));
        break;
      }
    }
  }

  // The account is created only here, after the user accepted the terms for
  // the identity the callback verified.
  async function signUp(): Promise<ActionResult> {
    try {
      await unwrap(
        api.POST('/auth/providers/signup', {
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
    signUpProvider,
    startSignIn,
    handleProviderReturn,
    signUp,
    closeSignUpModal,
  };
}
