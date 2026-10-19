<script setup lang="ts">
import { RefreshCw, UserRoundPlus, Ban, Search, MicOff } from '@lucide/vue';
import { useI18n } from 'vue-i18n';
import type { HelpSection } from '@/common/types';
import { computed, ref } from 'vue';
import type { GroupMember } from '@/modules/groups/types';
import { useGroupMembers } from '@/modules/groups/composables/useGroupMembers';
import { useGroupMemberRoles } from '@/modules/groups/composables/useGroupMemberRoles';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { rankByQuery } from '@/common/utils/searchRank';
import { groupMemberRoute } from '@/modules/groups/utils/routes';

const i18n = useI18n();
const { t, locale } = i18n;
const tm = i18n.tm.bind(i18n);

function formatRelativeTime(dateStr: string | undefined): string {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffMins = Math.floor(diffMs / 60000);

    if (diffMins < 1) {
      return t('common.just_now');
    }

    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) {
      const rtf = new Intl.RelativeTimeFormat(locale.value, {
        numeric: 'always',
      });
      if (diffHours < 1) {
        return rtf.format(-diffMins, 'minute');
      }
      return rtf.format(-diffHours, 'hour');
    }

    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 30) {
      const rtf = new Intl.RelativeTimeFormat(locale.value, {
        numeric: 'auto',
      });
      return rtf.format(-diffDays, 'day');
    }

    const diffMonths = Math.floor(diffDays / 30);
    if (diffMonths < 12) {
      const rtf = new Intl.RelativeTimeFormat(locale.value, {
        numeric: 'always',
      });
      return rtf.format(-diffMonths, 'month');
    }

    const diffYears = Math.floor(diffDays / 365);
    const rtf = new Intl.RelativeTimeFormat(locale.value, {
      numeric: 'always',
    });
    return rtf.format(-diffYears, 'year');
  } catch {
    return '';
  }
}

const {
  members,
  loadingMembers: loading,
  membersLoadFailed,
  loadMembers,
} = useGroupMembers();
const { roleLabels } = useGroupMemberRoles();

const { checkPermission } = useGroups();
const userStore = useUserStore();
const canModerateMembers = computed(() => checkPermission('moderate_members'));

const memberCountLabel = computed(() =>
  t('groups.members.count', members.value.length),
);

const searchQuery = ref('');
const filteredMembers = computed(() =>
  rankByQuery(members.value, searchQuery.value, (member) => [
    { text: member.generatedName, weight: 1 },
    { text: roleLabels.value[member.role], weight: 0.8 },
  ]),
);

function isSelf(member: GroupMember): boolean {
  return member.userId === userStore.user?.id;
}

const groupId = useGroupPageId();
</script>

<template>
  <div class="flex flex-1 flex-col">
    <!-- Subpages navigation list above the members list -->
    <div
      v-if="canModerateMembers"
      class="flex max-w-200 flex-col mx-auto mb-6 max-md:-mx-6 md:w-full"
    >
      <BaseList
        :to="{
          name: 'group-admin',
          params: { groupId, tab: 'members', subTab: 'invites' },
        }"
      >
        <template #icon>
          <UserRoundPlus :size="20" :stroke-width="1.8" />
        </template>
        <template #label>
          {{ t('groups.invites.title') }}
        </template>
      </BaseList>

      <BaseList
        :separator="false"
        :to="{
          name: 'group-admin',
          params: { groupId, tab: 'members', subTab: 'banned' },
        }"
      >
        <template #icon>
          <Ban :size="20" :stroke-width="1.8" />
        </template>
        <template #label>
          {{ t('groups.members.banned.title') }}
        </template>
      </BaseList>
    </div>

    <BasePageHeader>
      <template #info>
        <BaseInfoButton
          :title="t('groups.members.help.title')"
          :sections="tm('groups.members.help.sections') as HelpSection[]"
        />
      </template>

      <template #action>
        <BaseTooltip :content="t('common.actions.refresh')">
          <BaseButton
            :disabled="loading"
            variant="ghost"
            :icon="RefreshCw"
            @click="loadMembers"
          />
        </BaseTooltip>
      </template>
    </BasePageHeader>

    <div v-if="loading && members.length === 0" class="flex justify-center p-8">
      <BaseSpinner />
    </div>
    <BaseLoadError
      v-else-if="membersLoadFailed"
      class="w-full max-w-200 mx-auto"
      @retry="loadMembers"
    >
      {{ t('groups.errors.load_members') }}
    </BaseLoadError>

    <div v-else class="flex w-full max-w-200 flex-1 flex-col mx-auto">
      <div class="mb-4">
        <BaseSearchInput
          id="group-member-search"
          v-model="searchQuery"
          :placeholder="t('groups.members.search')"
        />
      </div>

      <p class="text-on-ghost-muted text-sm mt-0! mb-2!">
        {{ memberCountLabel }}
      </p>

      <BaseEmptyState
        v-if="filteredMembers.length === 0"
        class="flex-1"
        :icon="Search"
      >
        {{ t('common.search.empty.title', { query: searchQuery.trim() }) }}
        <template #message>{{ t('common.search.empty.description') }}</template>
      </BaseEmptyState>

      <div class="flex flex-col max-md:-mx-6">
        <BaseList
          v-for="(member, index) in filteredMembers"
          :key="member.userId"
          :separator="index < filteredMembers.length - 1"
          :to="groupMemberRoute(groupId, member.userId)"
        >
          <template #icon>
            <BaseAvatar :name="member.generatedName" :size="10" />
          </template>
          <template #label>
            <span class="flex min-w-0 items-center gap-2">
              <span class="truncate">{{ member.generatedName }}</span>
              <span
                v-if="isSelf(member)"
                class="shrink-0 rounded-full bg-action px-2 text-xs/5 font-semibold text-on-action"
                >{{ t('groups.members.you') }}</span
              >
              <span
                v-if="member.muted"
                class="flex shrink-0 text-on-ghost-muted"
                :title="t('groups.members.muted')"
              >
                <MicOff :size="20" aria-hidden="true" />
                <span class="sr-only">{{ t('groups.members.muted') }}</span>
              </span>
            </span>
          </template>
          <template #desc>
            {{ formatRelativeTime(member.joinedAt) }}
          </template>
          <template #value>{{ roleLabels[member.role] }}</template>
        </BaseList>
      </div>
    </div>
  </div>
</template>
