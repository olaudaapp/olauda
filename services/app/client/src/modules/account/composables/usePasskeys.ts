import { computed, watch } from 'vue';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import type { PasskeyList, PasskeySummary } from '@/api/schema';
import {
  accountKeys,
  passkeysQuery,
} from '@/modules/account/utils/accountQueries';
import {
  isPasskeyDismissed,
  passkeyErrorMessage,
} from '@/modules/auth/utils/passkeyErrors';
import { useLoadErrorToast } from '@/common/composables/useLoadErrorToast';

export type PasskeyActionResult =
  | { ok: true }
  | { ok: false; dismissed: true }
  | { ok: false; dismissed: false; error: string };

interface SignalCapablePublicKeyCredential {
  signalAllAcceptedCredentials?: (options: {
    rpId: string;
    userId: string;
    allAcceptedCredentialIds: string[];
  }) => Promise<void>;
}

/**
 * Tells the passkey manager which passkeys the account still accepts, so it
 * can hide those removed here, including ones removed on another device.
 */
function signalAcceptedPasskeys(list: PasskeyList): void {
  const credential =
    globalThis.PublicKeyCredential as unknown as SignalCapablePublicKeyCredential;
  if (typeof credential?.signalAllAcceptedCredentials !== 'function') return;

  credential
    .signalAllAcceptedCredentials({
      rpId: list.rpId,
      userId: list.userHandle,
      allAcceptedCredentialIds: list.passkeys.map((p) => p.credentialId),
    })
    .catch(() => {
      // Best effort: most browsers do not support the signal API yet.
    });
}

/**
 * Manages the signed-in user's passkeys in the account settings. Adding one
 * is an account action at the authorization server.
 */
export function usePasskeys() {
  const queryClient = useQueryClient();

  const list = useQuery(passkeysQuery());
  const passkeys = computed(() => list.data.value?.passkeys ?? []);

  watch(list.data, (current) => current && signalAcceptedPasskeys(current));
  useLoadErrorToast(list, (error) =>
    passkeyErrorMessage(error, 'account.errors.load_passkeys'),
  );

  const changed = () =>
    queryClient.invalidateQueries({ queryKey: accountKeys.all });

  const rename = useMutation({
    mutationFn: ({
      passkey,
      name,
    }: {
      passkey: PasskeySummary;
      name: string;
    }) =>
      unwrap(
        api.PATCH('/passkeys/{id}', {
          params: { path: { id: passkey.id } },
          body: { name },
        }),
      ),
    onSettled: changed,
  });

  const remove = useMutation({
    mutationFn: (passkey: PasskeySummary) =>
      unwrap(
        api.DELETE('/passkeys/{id}', { params: { path: { id: passkey.id } } }),
      ),
    onSettled: changed,
  });

  async function settle(
    action: Promise<unknown>,
    fallbackKey: string,
  ): Promise<PasskeyActionResult> {
    try {
      await action;
      return { ok: true };
    } catch (err: unknown) {
      if (isPasskeyDismissed(err)) return { ok: false, dismissed: true };
      return {
        ok: false,
        dismissed: false,
        error: passkeyErrorMessage(err, fallbackKey),
      };
    }
  }

  return {
    passkeys,
    loading: list.isPending,
    loadFailed: list.isError,
    fetchPasskeys: () => list.refetch(),
    renamePasskey: (passkey: PasskeySummary, name: string) =>
      settle(
        rename.mutateAsync({ passkey, name }),
        'account.errors.rename_passkey',
      ),
    removePasskey: (passkey: PasskeySummary) =>
      settle(remove.mutateAsync(passkey), 'account.errors.remove_passkey'),
  };
}
