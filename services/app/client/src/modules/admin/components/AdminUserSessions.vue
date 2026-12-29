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
  <BaseLoading v-if="loading" />
  <BaseLoadError v-else-if="loadFailed" @retry="reload">
    {{ t('admin.users.errors.load_sessions') }}
  </BaseLoadError>
  <p v-else-if="!sessions.length" class="type-secondary">
    {{ t('admin.users.sessions.empty') }}
  </p>
  <ul v-else class="list-bleed">
    <li v-for="(session, index) in sessions" :key="session.familyId">
      <AccountSessionRow
        :session="session"
        :separator="index < sessions.length - 1"
      >
        <dl class="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
          <template v-if="session.app">
            <dt class="text-on-ghost-muted">
              {{ t('admin.users.sessions.fields.app_version') }}
            </dt>
            <dd class="tabular-nums select-all">
              {{ session.app.version ?? t('common.unknown') }}
            </dd>
          </template>
          <dt class="text-on-ghost-muted">
            {{ t('admin.users.sessions.fields.signed_in') }}
          </dt>
          <dd class="tabular-nums">{{ fmtDateTime(session.issuedAt) }}</dd>
          <dt class="text-on-ghost-muted">
            {{ t('admin.users.sessions.fields.last_active') }}
          </dt>
          <dd class="tabular-nums">
            {{ fmtDateTime(session.lastUsedAt) }}
          </dd>
          <dt class="text-on-ghost-muted">
            {{ t('admin.users.sessions.fields.ip_address') }}
          </dt>
          <dd class="font-mono break-all select-all">
            {{ session.ipAddress ?? t('common.unknown') }}
          </dd>
          <dt class="text-on-ghost-muted">
            {{ t('admin.users.sessions.fields.user_agent') }}
          </dt>
          <dd class="font-mono text-xs break-all select-all">
            {{ session.userAgent ?? t('common.unknown') }}
          </dd>
        </dl>

        <template v-if="!user.isSuperadmin" #action>
          <BaseIconButton
            :label="t('account.actions.sign_out_device')"
            :icon="Trash2"
            :loading="signingOutId === session.familyId"
            @click="signOutSession(session)"
          />
        </template>
      </AccountSessionRow>
    </li>
  </ul>
</template>
