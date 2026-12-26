<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { MicOff, UserRoundX } from '@lucide/vue';
import { useGroupMembers } from '@/modules/groups/composables/useGroupMembers';
import {
  isMemberRole,
  useGroupMemberRoles,
} from '@/modules/groups/composables/useGroupMemberRoles';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { groupMembersRoute } from '@/modules/groups/utils/routes';
import GroupSettingsMembersRemoveModal from '@/modules/groups/components/GroupSettingsMembersRemoveModal.vue';

const props = defineProps<{
  userId: string;
}>();

const { t, locale } = useI18n();
const router = useRouter();
const groupId = useGroupPageId();
const userStore = useUserStore();

const {
  members,
  membersLoaded,
  loadingMembers,
  loadMembers,
  assignRole,
  removeMember,
  setMuted,
} = useGroupMembers();
const { roleLabels, roleOptionsFor } = useGroupMemberRoles();

const member = computed(
  () => members.value.find((m) => m.userId === props.userId) ?? null,
);

const isSelf = computed(() => props.userId === userStore.user?.id);

const joinedOn = computed(() =>
  member.value
    ? new Intl.DateTimeFormat(locale.value, { dateStyle: 'long' }).format(
        new Date(member.value.joinedAt),
      )
    : '',
);

const canAssignRole = computed(
  () => (member.value?.assignableRoles.length ?? 0) > 0,
);
const canManage = computed(
  () =>
    canAssignRole.value || !!member.value?.canMute || !!member.value?.canRemove,
);

function onRoleChange(value: string) {
  if (member.value && isMemberRole(value)) assignRole(member.value, value);
}

function showAllMembers() {
  void router.push(groupMembersRoute(groupId));
}

const isRemoving = ref(false);

function confirmRemove(ban: boolean) {
  isRemoving.value = false;
  removeMember(props.userId, ban, showAllMembers);
}
</script>

<template>
  <div class="flex w-full flex-1 flex-col">
    <div v-if="member" class="flex flex-col gap-8">
      <header class="flex items-center gap-4">
        <BaseAvatar
          :name="member.name"
          :picture="member.avatarUrl"
          :size="16"
        />
        <div class="flex flex-col gap-1 min-w-0">
          <h2 class="min-w-0 break-words [overflow-wrap:anywhere]">
            {{ member.name }}
          </h2>
          <span
            v-if="member.muted || isSelf"
            class="flex shrink-0 items-center gap-2 text-base/tight font-medium text-on-ghost-muted"
          >
            <template v-if="isSelf">{{ t('groups.members.you') }}</template>
            <template v-else-if="member.muted">
              <MicOff :size="20" aria-hidden="true" />
              {{ t('groups.members.muted') }}
            </template>
          </span>
        </div>
      </header>

      <dl class="grid grid-cols-2 gap-x-6 gap-y-3 m-0">
        <div class="min-w-0">
          <dt class="text-sm text-on-ghost-muted">
            {{ t('groups.members.role') }}
          </dt>
          <dd class="m-0 font-semibold">{{ roleLabels[member.role] }}</dd>
        </div>
        <div class="min-w-0">
          <dt class="text-sm text-on-ghost-muted">
            {{ t('groups.members.member_since') }}
          </dt>
          <dd class="m-0 font-semibold">{{ joinedOn }}</dd>
        </div>
      </dl>

      <section v-if="canManage" class="flex flex-col gap-2">
        <h3>{{ t('groups.members.manage') }}</h3>
        <div class="flex flex-col gap-4">
          <div
            v-if="canAssignRole || member.canMute"
            class="flex flex-col -mx-6"
          >
            <BaseList
              v-if="canAssignRole"
              select
              :separator="member.canMute"
              :model-value="member.role"
              :title="t('groups.members.role')"
              :options="roleOptionsFor(member)"
              @update:model-value="onRoleChange"
              ><template #label>{{ t('groups.members.role') }}</template
              ><template #desc>{{
                t('groups.members.role_hint', {
                  name: member.name,
                })
              }}</template></BaseList
            >

            <BaseList
              v-if="member.canMute"
              toggle
              :separator="false"
              :checked="!!member.muted"
              @update:checked="setMuted(member.userId, $event)"
              ><template #label>{{ t('groups.members.mute') }}</template
              ><template #desc>{{
                t('groups.members.mute_hint', {
                  name: member.name,
                })
              }}</template></BaseList
            >
          </div>

          <BaseButton
            v-if="member.canRemove"
            form
            variant="danger"
            @click="isRemoving = true"
          >
            {{ t('common.actions.remove') }}
          </BaseButton>
        </div>
      </section>
    </div>

    <div v-else-if="loadingMembers" class="flex justify-center p-8">
      <BaseSpinner />
    </div>

    <BaseEmptyState
      v-else-if="membersLoaded"
      class="flex-1"
      :icon="UserRoundX"
      :primary-action="showAllMembers"
    >
      {{ t('groups.members.not_found.title') }}
      <template #message>{{
        t('groups.members.not_found.description')
      }}</template>
      <template #primary-action-label>{{
        t('groups.actions.show_all_members')
      }}</template>
    </BaseEmptyState>

    <BaseLoadError v-else @retry="loadMembers">
      {{ t('groups.errors.load_members') }}
    </BaseLoadError>

    <GroupSettingsMembersRemoveModal
      :open="isRemoving"
      :name="member?.name ?? ''"
      @confirm="confirmRemove"
      @cancel="isRemoving = false"
    />
  </div>
</template>
