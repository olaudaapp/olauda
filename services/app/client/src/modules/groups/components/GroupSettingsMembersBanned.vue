<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { BanIcon } from '@/common/icons';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useGroupBans } from '@/modules/groups/composables/useGroupBans';
import { useIsMobileViewport } from '@/common/composables/useViewport';

const {
  bannedUsers,
  loadingBannedUsers: loading,
  bansLoadFailed: loadFailed,
  loadBans,
  revertBan,
} = useGroupBans();

const { t, locale } = useI18n();
const isMobile = useIsMobileViewport();
const { checkPermission } = useGroups();
const canModerateMembers = computed(() => checkPermission('moderate_members'));

function bannedOnLabel(bannedAt: string): string {
  return t('groups.members.banned.since', {
    date: new Date(bannedAt).toLocaleDateString(locale.value),
  });
}
</script>

<template>
  <div class="flex flex-1 flex-col">
    <BaseLoading v-if="loading && bannedUsers.length === 0" />
    <BaseLoadError v-else-if="loadFailed" @retry="loadBans">
      {{ t('groups.errors.load_banned') }}
    </BaseLoadError>
    <BaseEmptyState
      v-else-if="bannedUsers.length === 0"
      class="flex-1"
      :icon="BanIcon"
    >
      {{ t('groups.members.banned.empty') }}
    </BaseEmptyState>
    <div v-else class="list-bleed">
      <BaseList
        v-for="(user, index) in bannedUsers"
        :key="user.userId"
        readonly
        :desc="bannedOnLabel(user.bannedAt)"
        :separator="index < bannedUsers.length - 1"
      >
        <!-- Without the picture, names fit on a phone. -->
        <template v-if="!isMobile" #icon>
          <BaseAvatar
            :name="user.name"
            :picture="user.avatarUrl"
            :person-id="user.userId"
            :size="10"
          />
        </template>
        <template #label>
          <span class="block max-md:truncate">{{ user.name }}</span>
        </template>
        <BaseButton
          :disabled="!canModerateMembers"
          @click="revertBan(user.userId)"
        >
          {{ t('groups.actions.unban') }}
        </BaseButton>
      </BaseList>
    </div>
  </div>
</template>
