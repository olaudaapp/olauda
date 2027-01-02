<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { BanIcon, InviteIcon, MutedIcon, SearchIcon } from '@/common/icons';
import type { HelpSection } from '@/common/types';
import { computed, ref } from 'vue';
import type { GroupMember } from '@/modules/groups/types';
import { useGroupMembers } from '@/modules/groups/composables/useGroupMembers';
import { useGroupMenuActions } from '@/modules/groups/composables/useGroupMenuActions';
import { useGroupMemberRoles } from '@/modules/groups/composables/useGroupMemberRoles';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { rankByQuery } from '@/common/utils/searchRank';
import { groupMemberRoute } from '@/modules/groups/utils/routes';
import { timeAgo } from '@/modules/groups/utils/timeAgo';

const i18n = useI18n();
const { t, locale } = i18n;
const tm = i18n.tm.bind(i18n);

function joinedAgo(joinedAt: string | undefined): string {
  if (!joinedAt) return '';
  const date = new Date(joinedAt);
  if (isNaN(date.getTime())) return '';
  return timeAgo(date, new Date(), locale.value, t('common.just_now'));
}

const {
  members,
  loadingMembers: loading,
  membersLoadFailed,
  loadMembers,
} = useGroupMembers();
const { roleLabel } = useGroupMemberRoles();

const { checkPermission } = useGroups();
const userStore = useUserStore();
const canInviteMembers = computed(() => checkPermission('invite_members'));
const canModerateMembers = computed(() => checkPermission('moderate_members'));
const { inviteMembers } = useGroupMenuActions();

const memberCountLabel = computed(() =>
  t('groups.members.count', members.value.length),
);

const searchQuery = ref('');
const filteredMembers = computed(() =>
  rankByQuery(members.value, searchQuery.value, (member) => [
    { text: member.name, weight: 1 },
    { text: roleLabel(member.role), weight: 0.8 },
  ]),
);

function isSelf(member: GroupMember): boolean {
  return member.userId === userStore.user?.id;
}

const groupId = useGroupPageId();
</script>

<template>
  <div class="flex flex-1 flex-col">
    <!-- What concerns all members, above the list of them -->
    <div v-if="canInviteMembers || canModerateMembers" class="list-bleed mb-6">
      <BaseList
        v-if="canInviteMembers"
        :icon="InviteIcon"
        :label="t('groups.actions.invite')"
        :separator="canModerateMembers"
        @click="inviteMembers(groupId)"
      />

      <BaseList
        v-if="canModerateMembers"
        :icon="BanIcon"
        :label="t('groups.members.banned.title')"
        :separator="false"
        :to="{
          name: 'group-admin',
          params: { groupId, tab: 'members', subTab: 'banned' },
        }"
      />
    </div>

    <BaseLoading v-if="loading && members.length === 0" />
    <BaseLoadError v-else-if="membersLoadFailed" @retry="loadMembers">
      {{ t('groups.errors.load_members') }}
    </BaseLoadError>

    <div v-else class="flex w-full flex-1 flex-col">
      <div class="mb-4">
        <BaseSearchInput
          id="group-member-search"
          v-model="searchQuery"
          :placeholder="t('groups.members.search')"
        />
      </div>

      <div class="flex items-center gap-1.5 mb-2">
        <p class="type-secondary">{{ memberCountLabel }}</p>
        <BaseInfoButton
          :icon-size="16"
          :title="t('groups.members.help.title')"
          :sections="tm('groups.members.help.sections') as HelpSection[]"
        />
      </div>

      <BaseEmptyState
        v-if="filteredMembers.length === 0"
        :message="t('common.search.empty.description')"
        class="flex-1"
        :icon="SearchIcon"
      >
        {{ t('common.search.empty.title', { query: searchQuery.trim() }) }}
      </BaseEmptyState>

      <div class="list-bleed">
        <BaseList
          v-for="(member, index) in filteredMembers"
          :key="member.userId"
          :desc="joinedAgo(member.joinedAt)"
          :value="roleLabel(member.role)"
          :separator="index < filteredMembers.length - 1"
          :to="groupMemberRoute(groupId, member.userId)"
        >
          <template #icon>
            <BaseAvatar
              :name="member.name"
              :picture="member.avatarUrl"
              :person-id="member.userId"
              :size="10"
            />
          </template>
          <template #label>
            <span class="flex min-w-0 items-center gap-2">
              <span class="truncate">{{ member.name }}</span>
              <BaseBadge v-if="isSelf(member)" tone="action">{{
                t('groups.members.you')
              }}</BaseBadge>
              <span
                v-if="member.muted"
                class="flex shrink-0 text-on-ghost-muted"
                :title="t('groups.members.muted')"
              >
                <MutedIcon :size="20" aria-hidden="true" />
                <span class="sr-only">{{ t('groups.members.muted') }}</span>
              </span>
            </span>
          </template>
        </BaseList>
      </div>
    </div>
  </div>
</template>
