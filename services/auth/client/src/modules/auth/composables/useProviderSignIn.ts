import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import api, { unwrap } from '@/api/client';
import type { PendingProviderSignUpDto, Provider } from '@/api/schema';
import { useToast } from '@/common/composables/useToast';
import i18n from '@/i18n';
import { authErrorMessage } from '@/modules/auth/utils/authErrors';
import {
  authorizationRequest,
  continueAuthorization,
} from '@/modules/auth/utils/authorization';
import { parseProvider } from '@/modules/auth/utils/providers';

/** The sign-up with a provider that waits for the terms, or `null`. */
const pendingSignUp = ref<PendingProviderSignUpDto | null>(null);

type ActionResult = { ok: true } | { ok: false; error: string };

/**
 * The reasons a sign-in with a provider comes back with that the user can
 * act on. Any other reason is a failure on the way and gets the provider's
 * generic message.
 */
const REASON_KEYS: Record<Provider, Partial<Record<string, string>>> = {
  google: {
    account_suspended: 'auth.errors.account_suspended',
    account_taken: 'auth.errors.google_account_taken',
    registration_paused: 'auth.errors.sign_ups_paused',
    network_blocked: 'auth.errors.network_blocked',
  },
  apple: {
    account_suspended: 'auth.errors.account_suspended',
    account_taken: 'auth.errors.apple_account_taken',
    registration_paused: 'auth.errors.sign_ups_paused',
    network_blocked: 'auth.errors.network_blocked',
  },
};

const FAILURE_KEYS: Record<Provider, string> = {
  google: 'auth.errors.sign_in_with_google',
  apple: 'auth.errors.sign_in_with_apple',
};

// The user went back at the provider, which is their choice and no error.
const CANCELLED = 'access_denied';

/** Signing in and up with Google or Apple at the auth client. */
export function useProviderSignIn() {
  const { t } = useI18n();
  const router = useRouter();

  // A full navigation: the server answers with a redirect to the provider,
  // and the provider's answer comes back to the server, not to this page.
  function initiateSignIn(provider: Provider): void {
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

  async function showPendingSignUp(provider: Provider): Promise<void> {
    try {
      pendingSignUp.value = await unwrap(api.GET('/auth/pending-signup'));
    } catch (err: unknown) {
      useToast().error(authErrorMessage(err, t(FAILURE_KEYS[provider])));
    }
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
    const provider = parseProvider(params.get('provider')) ?? 'google';

    switch (result) {
      case 'success':
        continueAuthorization();
        break;

      case 'signup-required':
        void showPendingSignUp(provider);
        break;

      case 'error': {
        const reason = params.get('reason');
        if (reason === CANCELLED) break;
        useToast().error(
          t(
            (reason && REASON_KEYS[provider][reason]) || FAILURE_KEYS[provider],
          ),
        );
        break;
      }
    }
  }

  function postSignUp(provider: Provider) {
    const options = {
      body: { acceptedTerms: true, language: i18n.global.locale.value },
    };
    return provider === 'apple'
      ? api.POST('/auth/apple/signup', options)
      : api.POST('/auth/google/signup', options);
  }

  // The account is created only here, after the user accepted the terms for
  // the identity the provider's callback verified.
  async function signUp(provider: Provider): Promise<ActionResult> {
    try {
      await unwrap(postSignUp(provider));
      pendingSignUp.value = null;
      return { ok: true };
    } catch (err: unknown) {
      return {
        ok: false,
        error: authErrorMessage(err, t('auth.errors.sign_up')),
      };
    }
  }

  function closeSignUpModal(): void {
    pendingSignUp.value = null;
  }

  return {
    pendingSignUp,
    initiateSignIn,
    handleProviderReturn,
    signUp,
    closeSignUpModal,
  };
}
