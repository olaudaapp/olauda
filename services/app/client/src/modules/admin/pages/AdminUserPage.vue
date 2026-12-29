<script setup lang="ts">
import { computed, watchEffect } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { ChevronLeft, ScrollText } from '@lucide/vue';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useAdminUser } from '@/modules/admin/composables/useAdminUser';
import { useAdminUserActions } from '@/modules/admin/composables/useAdminUserActions';
import { useAdminFormat } from '@/modules/admin/composables/useAdminFormat';
import AdminUserMemberships from '@/modules/admin/components/AdminUserMemberships.vue';
import AdminUserSessions from '@/modules/admin/components/AdminUserSessions.vue';
import { useBackButton } from '@/common/composables/useBackButton';

const props = defineProps<{
  userId: string;
}>();

const { t } = useI18n();
const router = useRouter();
const userStore = useUserStore();
useBackButton(true);
const { fmtDate, fmtDateTime } = useAdminFormat();
const { user, memberships, state, reload, changingGroupId, changeRole } =
  useAdminUser(() => props.userId);
const { pendingAction, toggleBan, resetMfa, deleteUser } =
  useAdminUserActions(user);

const ownsGroup = computed(() =>
  memberships.value.some((m) => m.role === 'owner'),
);

// Superadmins turn their own two-factor authentication off in their settings.
const canResetMfa = computed(
  () => user.value?.mfaEnabled === true && user.value.id !== userStore.user?.id,
);

const status = computed(() => {
  if (!user.value) return null;
  if (user.value.isSuperadmin) return { key: 'admin', class: 'text-accent' };
  if (user.value.isBanned) return { key: 'banned', class: 'text-danger' };
  return { key: 'active', class: 'text-success' };
});

const facts = computed(() => {
  const u = user.value;
  if (!u) return [];
  return [
    { key: 'registered', value: fmtDate(u.createdAt) },
    {
      key: 'last_login',
      value: u.lastLoginAt
        ? fmtDateTime(u.lastLoginAt)
        : t('admin.users.details.facts.never'),
    },
    {
      key: 'mfa',
      value: t(
        `admin.users.details.facts.${u.mfaEnabled ? 'mfa_on' : 'mfa_off'}`,
      ),
    },
    { key: 'groups', value: String(memberships.value.length) },
  ];
});

/**
 * Stepping back returns to the page this one was opened from, as it was left.
 * A page opened from a link has nothing of this app behind it to step back to.
 */
function leave() {
  if (router.options.history.state.back) router.back();
  else void router.push({ name: 'admin-users' });
}

async function onDelete() {
  if (await deleteUser()) leave();
}

watchEffect(() => {
  if (user.value) document.title = `${user.value.username} | Olauda`;
});
</script>

<template>
  <div class="flex min-h-full max-w-page flex-col">
    <BaseButton
      variant="ghost"
      :icon="ChevronLeft"
      class="self-start -ml-3 mb-2"
      @click="leave"
    >
      {{ t('admin.users.title') }}
    </BaseButton>

    <BaseLoading v-if="state === 'loading' && !user" />
    <BaseEmptyState v-else-if="state === 'not-found'" class="flex-1">
      {{ t('admin.users.details.not_found') }}
    </BaseEmptyState>
    <BaseLoadError v-else-if="state === 'failed'" @retry="reload">
      {{ t('admin.users.errors.load_user') }}
    </BaseLoadError>
    <div
      v-else-if="user"
      class="flex flex-col gap-8"
      :class="{ 'opacity-60 pointer-events-none': state === 'loading' }"
      :aria-busy="state === 'loading'"
    >
      <header class="flex flex-col gap-1">
        <div class="flex flex-wrap items-baseline gap-x-3">
          <h2 class="min-w-0 break-words">{{ user.username }}</h2>
          <span
            v-if="status"
            class="text-sm font-semibold"
            :class="status.class"
          >
            {{ t(`admin.users.status.${status.key}`) }}
          </span>
        </div>
        <div class="text-on-ghost-muted break-all">{{ user.email }}</div>
        <div
          class="font-mono text-xs text-on-ghost-subtle select-all break-all"
        >
          {{ user.id }}
        </div>
      </header>

      <dl class="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-3">
        <BaseFact
          v-for="fact in facts"
          :key="fact.key"
          :label="t(`admin.users.details.facts.${fact.key}`)"
          >{{ fact.value }}</BaseFact
        >
      </dl>

      <section class="list-bleed">
        <BaseList
          :icon="ScrollText"
          :label="t('admin.log.title')"
          :to="{ name: 'admin-log', query: { userId: user.id } }"
          :separator="false"
        />
      </section>

      <section class="flex flex-col gap-2">
        <p
          v-if="user.isSuperadmin"
          :class="{ 'border-b border-ghost-border': canResetMfa }"
        >
          {{ t('admin.users.details.superadmin_hint') }}
        </p>

        <BaseButton
          v-if="canResetMfa"
          form
          variant="ghost"
          surface
          :loading="pendingAction === 'reset_mfa'"
          :disabled="pendingAction !== null"
          @click="resetMfa"
        >
          {{ t('admin.users.actions.reset_mfa') }}
        </BaseButton>

        <BaseButton
          v-if="!user.isSuperadmin && user.isBanned"
          form
          variant="ghost"
          surface
          :loading="pendingAction === 'unban'"
          :disabled="pendingAction !== null"
          @click="toggleBan"
        >
          {{ t('admin.users.actions.unban') }}
        </BaseButton>

        <BaseButton
          v-else-if="!user.isSuperadmin"
          form
          variant="danger"
          :loading="pendingAction === 'ban'"
          :disabled="pendingAction !== null"
          @click="toggleBan"
        >
          {{ t('admin.users.actions.ban') }}
        </BaseButton>

        <div v-if="!user.isSuperadmin" class="flex flex-col gap-2">
          <BaseButton
            form
            variant="danger"
            :loading="pendingAction === 'delete'"
            :disabled="ownsGroup || pendingAction !== null"
            @click="onDelete"
          >
            {{ t('admin.users.actions.delete') }}
          </BaseButton>
          <p v-if="ownsGroup" class="type-secondary">
            {{ t('admin.users.details.owns_group') }}
          </p>
        </div>
      </section>

      <BaseSection :title="t('admin.users.details.groups')">
        <AdminUserMemberships
          :memberships="memberships"
          :changing-group-id="changingGroupId"
          @change-role="changeRole"
        />
      </BaseSection>

      <BaseSection :title="t('admin.users.sessions.title')">
        <AdminUserSessions :user="user" />
      </BaseSection>
    </div>
  </div>
</template>
