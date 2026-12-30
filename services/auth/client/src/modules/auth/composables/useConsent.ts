import { computed, ref, watch } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { useRouter } from 'vue-router';
import api, { unwrap } from '@/api/client';
import { apiErrorCode, apiErrorStatus } from '@/api/errors';
import { usePageRestore } from '@/common/composables/usePageRestore';
import { consentRequestQuery } from '@/modules/auth/utils/consentQueries';

const NOT_FOUND = 404;

/**
 * The consent page of an AI assistant: what it asks for, and the user's
 * answer, after which the browser goes back to the assistant either way. A
 * browser that is no longer signed in signs in first and comes back here
 * through the authorization server.
 */
export function useConsent(requestId: string) {
  const router = useRouter();
  const query = useQuery(consentRequestQuery(requestId));

  const deciding = ref(false);
  const decideError = ref<unknown>(null);

  const expired = computed(
    () =>
      apiErrorStatus(query.error.value) === NOT_FOUND ||
      apiErrorStatus(decideError.value) === NOT_FOUND,
  );

  watch(
    () => apiErrorCode(query.error.value ?? decideError.value),
    (code) => {
      if (code === 'AUTH_REQUIRED') void router.replace({ name: 'login' });
    },
    { immediate: true },
  );

  async function decide(allow: boolean, allowWrite: boolean): Promise<void> {
    if (deciding.value) return;
    deciding.value = true;
    decideError.value = null;
    try {
      const outcome = await unwrap(
        api.POST('/auth/consent/{request_id}', {
          params: { path: { request_id: requestId } },
          body: { allow, allowWrite },
        }),
      );
      // Stays busy while the browser leaves for the assistant.
      window.location.assign(outcome.redirectTo);
    } catch (err: unknown) {
      decideError.value = err;
      deciding.value = false;
    }
  }
  // Once answered, the request is gone and the page says so.
  usePageRestore(async () => {
    await query.refetch();
    deciding.value = false;
  });

  return {
    request: query.data,
    loading: query.isPending,
    loadFailed: computed(() => query.isError.value && !expired.value),
    reload: () => void query.refetch(),
    expired,
    deciding,
    decideError,
    decide,
  };
}
