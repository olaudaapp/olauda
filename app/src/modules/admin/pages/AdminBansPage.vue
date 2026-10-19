<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { RouteLocationRaw } from 'vue-router';
import { Ban } from '@lucide/vue';
import { useAdminBans } from '@/modules/admin/composables/useAdminBans';
import { useAdminFormat } from '@/modules/admin/composables/useAdminFormat';
import type { AdminBan } from '@/modules/admin/types';

const { t, n } = useI18n();
const { fmtDate } = useAdminFormat();
const {
  bans,
  total,
  loading,
  hasMore,
  loadingMore,
  loadMore,
  liftingId,
  liftBan,
} = useAdminBans();

const detailRoute = (ban: AdminBan): RouteLocationRaw =>
  ban.kind === 'user'
    ? { name: 'admin-user', params: { userId: ban.id } }
    : { name: 'admin-group', params: { adminGroupId: ban.id } };
</script>

<template>
  <BasePageHeader>
    {{ t('admin.bans.title') }}
    <template v-if="total" #info>
      <span class="text-sm text-on-ghost-muted tabular-nums">{{
        n(total)
      }}</span>
    </template>
  </BasePageHeader>

  <div v-if="loading" class="flex justify-center p-10">
    <BaseSpinner on="ghost" size="24px" />
  </div>
  <BaseEmptyState v-else-if="!bans.length" :icon="Ban">
    {{ t('admin.bans.empty') }}
  </BaseEmptyState>
  <div v-else class="flex flex-col gap-4">
    <ul class="flex flex-col divide-y divide-ghost-border">
      <li
        v-for="ban in bans"
        :key="`${ban.kind}-${ban.id}`"
        class="flex items-center gap-3 py-3"
      >
        <BaseAvatar :name="ban.name" :picture="ban.avatarUrl" :size="10" />
        <div class="flex min-w-0 flex-1 flex-col">
          <RouterLink
            :to="detailRoute(ban)"
            class="truncate font-medium hover:underline"
            >{{ ban.name }}</RouterLink
          >
          <span
            class="truncate text-sm text-on-ghost-muted"
            :title="ban.email"
            >{{
              ban.kind === 'group'
                ? t('admin.bans.owner', { email: ban.email })
                : ban.email
            }}</span
          >
          <span class="text-sm text-on-ghost-muted">
            {{ t(`admin.bans.kinds.${ban.kind}`) }} ·
            {{ t('admin.bans.since', { date: fmtDate(ban.bannedAt) }) }}
          </span>
        </div>
        <BaseButton
          size="sm"
          surface
          class="shrink-0"
          :loading="liftingId === ban.id"
          :disabled="liftingId !== undefined"
          @click="liftBan(ban)"
        >
          {{ t('admin.bans.lift') }}
        </BaseButton>
      </li>
    </ul>

    <BaseButton
      v-if="hasMore"
      variant="ghost"
      class="self-center"
      :loading="loadingMore"
      @click="loadMore"
    >
      {{ t('admin.bans.load_more') }}
    </BaseButton>
  </div>
</template>
