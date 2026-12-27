<script setup lang="ts">
import { computed } from 'vue';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import { LogOut } from '@lucide/vue';
import api, { unwrap } from '@/api/client';
import type { SessionInfo } from '@/api/schema';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import { useI18n } from 'vue-i18n';
import { formatDate } from '@/common/utils/formatDate';
import { useToast } from '@/common/composables/useToast';
import { useLoadErrorToast } from '@/common/composables/useLoadErrorToast';
import { apiErrorMessage } from '@/api/errors';
import AccountSessionRow from '@/modules/account/components/AccountSessionRow.vue';
import {
  accountKeys,
  sessionsQuery,
} from '@/modules/account/utils/accountQueries';
import { sessionDevice } from '@/modules/account/utils/sessions';

const { t } = useI18n();
const confirmModal = useConfirmModal();
const toast = useToast();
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
  onError: (err) =>
    toast.error(apiErrorMessage(err, t('account.errors.sign_out_device'))),
  onSettled: sessionsChanged,
});
const revokingId = computed(() =>
  revoke.isPending.value ? (revoke.variables.value?.familyId ?? null) : null,
);

const revokeOthers = useMutation({
  mutationFn: () => unwrap(api.POST('/auth/logout-others')),
  onError: (err) =>
    toast.error(apiErrorMessage(err, t('account.errors.sign_out_others'))),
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
    <p class="text-sm/relaxed text-on-ghost-muted m-0">
      {{ t('account.sessions.description') }}
    </p>

    <div v-if="loadFailed" class="flex justify-center">
      <BaseButton variant="ghost" @click="fetchSessions()">{{
        t('common.actions.retry')
      }}</BaseButton>
    </div>

    <div v-else-if="loading" class="flex flex-col">
      <template v-for="i in 3" :key="i">
        <div v-if="i > 1" class="separator ml-13"></div>
        <div class="flex gap-3 items-center py-3">
          <BaseSkeleton width="10" height="10" class="shrink-0" />
          <div class="flex flex-col gap-2 flex-1">
            <BaseSkeleton height="4" class="max-w-32" />
            <BaseSkeleton height="3" class="max-w-48" />
          </div>
        </div>
      </template>
    </div>

    <template v-else>
      <section v-if="currentSession" class="flex flex-col gap-1">
        <h3 class="text-sm font-semibold text-on-ghost-muted m-0">
          {{ t('account.sessions.this_device') }}
        </h3>
        <AccountSessionRow :session="currentSession" />
      </section>

      <section v-if="otherSessions.length > 0" class="flex flex-col gap-1">
        <div class="flex items-center justify-between gap-2">
          <h3 class="text-sm font-semibold text-on-ghost-muted m-0">
            {{ t('account.sessions.other_devices') }}
          </h3>
          <BaseButton
            :disabled="revokingAll"
            :loading="revokingAll"
            variant="ghost"
            size="sm"
            :icon="LogOut"
            @click="logoutAllOtherSessions"
          >
            {{ t('account.actions.sign_out_others') }}
          </BaseButton>
        </div>

        <div class="flex flex-col">
          <template
            v-for="(session, index) in otherSessions"
            :key="session.familyId"
          >
            <div v-if="index > 0" class="separator ml-13"></div>
            <AccountSessionRow :session="session">
              <template #meta>
                {{ formatDate(session.issuedAt) }}
              </template>
              <template #action>
                <BaseTooltip
                  :content="t('account.actions.sign_out_device')"
                  placement="bottom"
                >
                  <BaseButton
                    variant="ghost"
                    :icon="LogOut"
                    :loading="revokingId === session.familyId"
                    :aria-label="t('account.actions.sign_out_device')"
                    @click="revokeSession(session)"
                  />
                </BaseTooltip>
              </template>
            </AccountSessionRow>
          </template>
        </div>
      </section>
    </template>
  </div>
</template>
