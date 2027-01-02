<script setup lang="ts">
import { computed } from 'vue';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import type { SessionInfo } from '@/api/schema';
import { SignOutIcon } from '@/common/icons';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import { useI18n } from 'vue-i18n';
import { formatDate } from '@/common/utils/formatDate';
import { useLoadErrorToast } from '@/common/composables/useLoadErrorToast';
import { apiErrorMessage } from '@/api/errors';
import { toastError } from '@/api/toastError';
import AccountSessionRow from '@/modules/account/components/AccountSessionRow.vue';
import {
  accountKeys,
  sessionsQuery,
} from '@/modules/account/utils/accountQueries';
import { sessionDevice } from '@/modules/account/utils/sessions';

const { t } = useI18n();
const confirmModal = useConfirmModal();
const queryClient = useQueryClient();

const query = useQuery(sessionsQuery());
const {
  data,
  isPending: loading,
  isError: loadFailed,
  refetch: fetchSessions,
} = query;

useLoadErrorToast(query, (err) =>
  apiErrorMessage(err, t('account.errors.load_sessions')),
);

const sessions = computed(() => data.value?.sessions ?? []);

function isCurrentSession(session: SessionInfo): boolean {
  return session.familyId === data.value?.currentFamilyId;
}

const currentSession = computed(
  () => sessions.value.find(isCurrentSession) ?? null,
);
const otherSessions = computed(() =>
  sessions.value.filter((session) => !isCurrentSession(session)),
);

const sessionsChanged = () =>
  queryClient.invalidateQueries({ queryKey: accountKeys.sessions() });

const revoke = useMutation({
  mutationFn: (session: SessionInfo) =>
    unwrap(
      api.DELETE('/auth/sessions/{family_id}', {
        params: { path: { family_id: session.familyId } },
      }),
    ),
  onError: (err) => toastError(err, t('account.errors.sign_out_device')),
  onSettled: sessionsChanged,
});
const revokingId = computed(() =>
  revoke.isPending.value ? (revoke.variables.value?.familyId ?? null) : null,
);

const revokeOthers = useMutation({
  mutationFn: () => unwrap(api.POST('/auth/logout-others')),
  onError: (err) => toastError(err, t('account.errors.sign_out_others')),
  onSettled: sessionsChanged,
});
const revokingAll = revokeOthers.isPending;

async function revokeSession(session: SessionInfo) {
  const device = sessionDevice(session, t);
  const isConfirmed = await confirmModal.ask({
    title: t('account.sessions.confirm_sign_out.title'),
    content: device.isApp
      ? t('account.sessions.confirm_sign_out.description_app', device)
      : t('account.sessions.confirm_sign_out.description', device),
    submitText: t('auth.actions.sign_out'),
    danger: true,
  });
  if (isConfirmed) revoke.mutate(session);
}

async function logoutAllOtherSessions() {
  const isConfirmed = await confirmModal.ask({
    title: t('account.sessions.confirm_sign_out_others.title'),
    content: t('account.sessions.confirm_sign_out_others.description'),
    submitText: t('account.actions.sign_out_others'),
    danger: true,
  });
  if (isConfirmed) revokeOthers.mutate();
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <p class="type-prose">
      {{ t('account.sessions.description') }}
    </p>

    <BaseLoadError v-if="loadFailed" @retry="fetchSessions()">
      {{ t('account.errors.load_sessions') }}
    </BaseLoadError>

    <BaseListSkeleton v-else-if="loading" />

    <template v-else>
      <section v-if="currentSession" class="flex flex-col gap-1">
        <h3 class="type-group">
          {{ t('account.sessions.this_device') }}
        </h3>
        <div class="list-bleed">
          <AccountSessionRow :session="currentSession" :separator="false" />
        </div>
      </section>

      <section v-if="otherSessions.length > 0" class="flex flex-col gap-1">
        <div class="flex items-center justify-between gap-2">
          <h3 class="type-group">
            {{ t('account.sessions.other_devices') }}
          </h3>
          <BaseButton
            :disabled="revokingAll"
            :loading="revokingAll"
            variant="ghost"
            size="sm"
            :icon="SignOutIcon"
            @click="logoutAllOtherSessions"
          >
            {{ t('account.actions.sign_out_others') }}
          </BaseButton>
        </div>

        <div class="list-bleed">
          <AccountSessionRow
            v-for="(session, index) in otherSessions"
            :key="session.familyId"
            :session="session"
            :separator="index < otherSessions.length - 1"
          >
            <template #meta>
              {{ formatDate(session.issuedAt) }}
            </template>
            <template #action>
              <BaseIconButton
                :label="t('account.actions.sign_out_device')"
                :icon="SignOutIcon"
                :loading="revokingId === session.familyId"
                @click="revokeSession(session)"
              />
            </template>
          </AccountSessionRow>
        </div>
      </section>
    </template>
  </div>
</template>
