<script setup lang="ts">
import { RefreshCw, UserRoundPlus, Ban, Search, MicOff } from '@lucide/vue';
import { useI18n } from 'vue-i18n';
import { computed, ref } from 'vue';
import type { GroupMember } from '@/modules/groups/types';
import { useGroupMembers } from '@/modules/groups/composables/useGroupMembers';
import { useGroupMemberRoles } from '@/modules/groups/composables/useGroupMemberRoles';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { rankByQuery } from '@/common/utils/searchRank';
import { groupMemberRoute } from '@/modules/groups/utils/routes';

const { t, locale } = useI18n();

function formatRelativeTime(dateStr: string | undefined): string {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffMins = Math.floor(diffMs / 60000);

    if (diffMins < 1) {
      return t('auth.sessions.time.just_now');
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
  members.value.length === 1
    ? t('groups.settings.members.count_one')
    : t('groups.settings.members.count_other', {
        count: members.value.length,
      }),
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
          {{ t('groups.settings.members.invite_links.title') }}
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
          {{ t('groups.settings.members.ban_list.title') }}
        </template>
      </BaseList>
    </div>

    <BasePageHeader>
      <template #info>
        <BaseInfoButton
          :tooltip="t('groups.settings.members.info.tooltip')"
          :title="t('groups.settings.members.title')"
        >
          <h3>{{ t('groups.settings.members.info.headline') }}</h3>

          <h3>{{ t('groups.settings.members.info.list_title') }}</h3>
          <p>{{ t('groups.settings.members.info.list_text') }}</p>

          <h3>{{ t('groups.settings.members.info.role_title') }}</h3>
          <p>{{ t('groups.settings.members.info.role_text') }}</p>

          <h3>{{ t('groups.settings.members.info.mute_title') }}</h3>
          <p>{{ t('groups.settings.members.info.mute_text') }}</p>

          <h3>{{ t('groups.settings.members.info.remove_title') }}</h3>
          <p>{{ t('groups.settings.members.info.remove_text') }}</p>
        </BaseInfoButton>
      </template>

      <template #action>
        <BaseTooltip :content="t('common.buttons.refresh')">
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
      {{ t('groups.settings.members.errors.load') }}
    </BaseLoadError>

    <div v-else class="flex w-full max-w-200 flex-1 flex-col mx-auto">
      <div class="mb-4">
        <BaseSearchInput
          id="group-member-search"
          v-model="searchQuery"
          :placeholder="t('groups.settings.members.search_placeholder')"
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
        {{
          t('common.search_results.empty_title', { query: searchQuery.trim() })
        }}
        <template #message>{{
          t('common.search_results.empty_message')
        }}</template>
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
                >{{ t('groups.settings.members.you') }}</span
              >
              <span
                v-if="member.muted"
                class="flex shrink-0 text-on-ghost-muted"
                :title="t('groups.settings.members.muted')"
              >
                <MicOff :size="20" aria-hidden="true" />
                <span class="sr-only">{{
                  t('groups.settings.members.muted')
                }}</span>
              </span>
            </span>
          </template>
          <template #desc>
            {{
              t('groups.settings.members.joined', {
                time: formatRelativeTime(member.joinedAt),
              })
            }}
          </template>
          <template #value>{{ roleLabels[member.role] }}</template>
        </BaseList>
      </div>
    </div>
  </div>
</template>
