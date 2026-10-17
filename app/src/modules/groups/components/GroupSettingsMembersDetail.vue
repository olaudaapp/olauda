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

function toggleMute() {
  if (member.value) setMuted(member.value.userId, !member.value.muted);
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
  <div class="flex w-full max-w-200 flex-1 flex-col mx-auto">
    <div v-if="member" class="flex flex-col gap-8">
      <header class="flex items-center gap-4">
        <BaseAvatar :name="member.generatedName" :size="16" />
        <div class="flex min-w-0 flex-wrap items-center gap-x-2">
          <h2 class="min-w-0 break-words [overflow-wrap:anywhere]">
            {{ member.generatedName }}
          </h2>
          <span
            v-if="isSelf"
            class="shrink-0 rounded-full bg-action px-2 text-xs/5 font-semibold text-on-action"
            >{{ t('groups.settings.members.you') }}</span
          >
          <span
            v-if="member.muted"
            class="flex shrink-0 items-center gap-2 text-base/tight font-medium text-on-ghost-muted"
          >
            <MicOff :size="20" aria-hidden="true" />
            {{ t('groups.settings.members.muted') }}
          </span>
        </div>
      </header>

      <dl class="grid grid-cols-2 gap-x-6 gap-y-3 m-0">
        <div class="min-w-0">
          <dt class="text-sm text-on-ghost-muted">
            {{ t('groups.settings.members.detail.role') }}
          </dt>
          <dd class="m-0 font-semibold">{{ roleLabels[member.role] }}</dd>
        </div>
        <div class="min-w-0">
          <dt class="text-sm text-on-ghost-muted">
            {{ t('groups.settings.members.detail.joined_on') }}
          </dt>
          <dd class="m-0 font-semibold">{{ joinedOn }}</dd>
        </div>
      </dl>

      <section v-if="canManage" class="flex flex-col gap-3">
        <h3>{{ t('groups.settings.members.detail.manage') }}</h3>
        <ul class="m-0 list-none">
          <li
            v-if="canAssignRole"
            class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3"
          >
            <div class="min-w-0">
              <h3>
                {{ t('groups.settings.members.detail.role') }}
              </h3>
              <p class="m-0! text-sm text-on-ghost-muted">
                {{
                  t('groups.settings.members.detail.role_hint', {
                    name: member.generatedName,
                  })
                }}
              </p>
            </div>
            <BaseSelect
              :model-value="member.role"
              :form="false"
              classes="w-full sm:w-40"
              :title="t('groups.settings.members.detail.role')"
              :options="roleOptionsFor(member)"
              @update:model-value="onRoleChange"
            />
          </li>

          <li
            v-if="member.canMute"
            class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3"
          >
            <div class="min-w-0">
              <h3>
                {{ t('groups.settings.members.detail.mute.label') }}
              </h3>
              <p class="m-0! text-sm text-on-ghost-muted">
                {{
                  t(
                    member.muted
                      ? 'groups.settings.members.detail.mute.hint_muted'
                      : 'groups.settings.members.detail.mute.hint',
                    { name: member.generatedName },
                  )
                }}
              </p>
            </div>
            <BaseButton
              form
              class="shrink-0"
              variant="ghost"
              surface
              @click="toggleMute"
            >
              {{
                member.muted
                  ? t('groups.settings.members.actions.unmute')
                  : t('groups.settings.members.actions.mute')
              }}
            </BaseButton>
          </li>

          <li
            v-if="member.canRemove"
            class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3"
          >
            <div class="min-w-0">
              <h3>
                {{ t('groups.settings.members.actions.remove') }}
              </h3>
              <p class="m-0! text-sm text-on-ghost-muted">
                {{
                  t('groups.settings.members.detail.remove_hint', {
                    name: member.generatedName,
                  })
                }}
              </p>
            </div>
            <BaseButton
              form
              class="shrink-0"
              variant="danger"
              @click="isRemoving = true"
            >
              {{ t('groups.settings.members.remove_modal.submit_button') }}
            </BaseButton>
          </li>
        </ul>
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
      {{ t('groups.settings.members.detail.not_found') }}
      <template #message>{{
        t('groups.settings.members.detail.not_found_message')
      }}</template>
      <template #primary-action-label>{{
        t('groups.settings.members.detail.show_all')
      }}</template>
    </BaseEmptyState>

    <BaseLoadError v-else @retry="loadMembers">
      {{ t('groups.settings.members.errors.load') }}
    </BaseLoadError>

    <GroupSettingsMembersRemoveModal
      :open="isRemoving"
      :name="member?.generatedName ?? ''"
      @confirm="confirmRemove"
      @cancel="isRemoving = false"
    />
  </div>
</template>
