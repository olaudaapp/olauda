<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { Trash2 } from '@lucide/vue';
import type { AdminUser } from '@/modules/admin/types';
import { useAdminFormat } from '@/modules/admin/composables/useAdminFormat';
import { useAdminUserSessions } from '@/modules/admin/composables/useAdminUserSessions';
import AccountSessionRow from '@/modules/account/components/AccountSessionRow.vue';

const props = defineProps<{
  user: AdminUser;
}>();

const { t } = useI18n();
const { fmtDateTime } = useAdminFormat();
const { sessions, loading, loadFailed, reload, signingOutId, signOutSession } =
  useAdminUserSessions(() => props.user);
</script>

<template>
  <div v-if="loading" class="flex justify-center p-4">
    <BaseSpinner on="ghost" size="20px" />
  </div>
  <BaseLoadError v-else-if="loadFailed" @retry="reload">
    {{ t('admin.users.errors.load_sessions') }}
  </BaseLoadError>
  <p v-else-if="!sessions.length" class="text-sm text-on-ghost-muted m-0">
    {{ t('admin.users.sessions.empty') }}
  </p>
  <ul v-else class="m-0 p-0 list-none divide-y divide-ghost-border">
    <li v-for="session in sessions" :key="session.familyId">
      <AccountSessionRow :session="session">
        <dl
          class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 m-0 mt-2 text-sm"
        >
          <template v-if="session.app">
            <dt class="text-on-ghost-muted">
              {{ t('admin.users.sessions.fields.app_version') }}
            </dt>
            <dd class="m-0 tabular-nums select-all">
              {{ session.app.version ?? t('common.unknown') }}
            </dd>
          </template>
          <dt class="text-on-ghost-muted">
            {{ t('admin.users.sessions.fields.signed_in') }}
          </dt>
          <dd class="m-0 tabular-nums">{{ fmtDateTime(session.issuedAt) }}</dd>
          <dt class="text-on-ghost-muted">
            {{ t('admin.users.sessions.fields.last_active') }}
          </dt>
          <dd class="m-0 tabular-nums">
            {{ fmtDateTime(session.lastUsedAt) }}
          </dd>
          <dt class="text-on-ghost-muted">
            {{ t('admin.users.sessions.fields.ip_address') }}
          </dt>
          <dd class="m-0 font-mono break-all select-all">
            {{ session.ipAddress ?? t('common.unknown') }}
          </dd>
          <dt class="text-on-ghost-muted">
            {{ t('admin.users.sessions.fields.user_agent') }}
          </dt>
          <dd class="m-0 font-mono text-xs break-all select-all">
            {{ session.userAgent ?? t('common.unknown') }}
          </dd>
        </dl>

        <template v-if="!user.isSuperadmin" #action>
          <BaseTooltip
            :content="t('account.actions.sign_out_device')"
            placement="bottom"
          >
            <BaseButton
              variant="ghost"
              :icon="Trash2"
              class="self-start"
              :loading="signingOutId === session.familyId"
              :aria-label="t('account.actions.sign_out_device')"
              @click="signOutSession(session)"
            />
          </BaseTooltip>
        </template>
      </AccountSessionRow>
    </li>
  </ul>
</template>
