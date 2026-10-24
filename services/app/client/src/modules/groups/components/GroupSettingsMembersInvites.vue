<script setup lang="ts">
import { UserRoundPlus, Copy, Check, Undo2 } from '@lucide/vue';
import { useI18n } from 'vue-i18n';
import { formatDate } from '@/common/utils/formatDate';
import { ref } from 'vue';
import { useInvite } from '@/modules/groups/composables/useInvite';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useInviteModal } from '@/modules/groups/stores/useInviteModal';
import { useToast } from '@/common/composables/useToast';
import { useAbsoluteUrl } from '@/common/composables/useAbsoluteUrl';
import { inviteRoute } from '@/modules/groups/utils/invites';
import { groupMemberRoute } from '@/modules/groups/utils/routes';
import type { GroupInviteLog } from '@/modules/groups/types';
import { useGroupInvites } from '@/modules/groups/composables/useGroupInvites';

const { invites, loadingInvites: loading, revokeInvite } = useGroupInvites();

const { t } = useI18n();
const { createInvite } = useInvite();
const groupId = useGroupPageId();
const inviteModal = useInviteModal();
const toast = useToast();
const { absoluteUrl } = useAbsoluteUrl();

const loadingInvite = ref(false);
const copiedId = ref<string | null>(null);

async function inviteMember() {
  loadingInvite.value = true;
  try {
    const res = await createInvite(groupId);
    if (res.ok) {
      inviteModal.open({ groupId: groupId, token: res.token });
    } else {
      toast.error(res.error);
    }
  } finally {
    loadingInvite.value = false;
  }
}

async function copyLink(inviteId: string, token: string) {
  try {
    await navigator.clipboard.writeText(getInviteUrl(token));
    copiedId.value = inviteId;
    setTimeout(() => {
      if (copiedId.value === inviteId) {
        copiedId.value = null;
      }
    }, 3000);
  } catch {
    toast.error(t('common.errors.copy_link'));
  }
}

function isInviteActive(
  invite: GroupInviteLog,
): invite is GroupInviteLog & { token: string } {
  return (
    invite.token !== null &&
    invite.usedAt === null &&
    invite.revokedAt === null &&
    new Date(invite.expiresAt) > new Date()
  );
}

function getBadgeClass(invite: GroupInviteLog): string {
  if (invite.usedAt !== null) {
    return 'text-accent';
  }
  if (invite.revokedAt !== null) {
    return 'text-danger';
  }
  if (new Date(invite.expiresAt) <= new Date()) {
    return 'text-on-ghost-subtle';
  }
  return 'text-success';
}

function getBadgeLabel(invite: GroupInviteLog): string {
  if (invite.usedAt !== null) return t('groups.invites.status.used');
  if (invite.revokedAt !== null) return t('groups.invites.status.revoked');
  if (new Date(invite.expiresAt) <= new Date())
    return t('groups.invites.status.expired');
  return t('groups.invites.status.active');
}

function getInviteUrl(token: string): string {
  return absoluteUrl(inviteRoute(token));
}
</script>

<template>
  <div class="flex flex-1 flex-col">
    <div class="flex items-center justify-between gap-4 mb-4">
      <BaseButton
        type="button"
        variant="action"
        :loading="loadingInvite"
        :icon="UserRoundPlus"
        class="gap-2"
        @click="inviteMember"
      >
        {{ t('groups.actions.new_invite_link') }}
      </BaseButton>
    </div>

    <div
      v-if="loading && invites.length === 0"
      class="flex justify-center p-8 bg-surface border border-ghost-border rounded-xl"
    >
      <BaseSpinner />
    </div>
    <BaseEmptyState
      v-else-if="invites.length === 0"
      class="flex-1"
      :icon="UserRoundPlus"
    >
      {{ t('groups.invites.empty') }}
    </BaseEmptyState>
    <BaseTableWrapper v-else>
      <table>
        <thead>
          <tr>
            <th>{{ t('groups.invites.columns.link') }}</th>
            <th>
              {{ t('groups.invites.columns.status') }}
            </th>
            <th>{{ t('groups.invites.columns.created_by') }}</th>
            <th>{{ t('groups.invites.columns.created') }}</th>
            <th>
              {{ t('groups.invites.columns.expires') }}
            </th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="invite in invites" :key="invite.id">
            <td v-if="isInviteActive(invite)" class="truncate select-all">
              {{ getInviteUrl(invite.token) }}
            </td>
            <td v-else class="truncate text-on-ghost-subtle">—</td>
            <td :class="getBadgeClass(invite)" class="text-sm font-bold">
              {{ getBadgeLabel(invite) }}
            </td>
            <td>
              {{ invite.createdByName || t('groups.invites.system') }}
            </td>
            <td>
              {{ formatDate(invite.createdAt) }}
            </td>
            <td>
              <template v-if="invite.usedAt"
                >{{ t('groups.invites.used_by') }}
                <strong>
                  <BaseLink
                    v-if="invite.usedBy && invite.usedByName"
                    :to="groupMemberRoute(groupId, invite.usedBy)"
                    >{{ invite.usedByName }}</BaseLink
                  >
                  <template v-else>{{
                    invite.usedByName || t('common.select.unknown')
                  }}</template>
                </strong>
                ({{ formatDate(invite.usedAt) }})
              </template>
              <template v-else-if="invite.revokedAt"
                >{{ t('groups.invites.revoked_by') }}
                <strong>
                  <BaseLink
                    v-if="invite.revokedBy && invite.revokedByName"
                    :to="groupMemberRoute(groupId, invite.revokedBy)"
                    >{{ invite.revokedByName }}</BaseLink
                  >
                  <template v-else>{{
                    invite.revokedByName || t('common.select.unknown')
                  }}</template>
                </strong>
                ({{ formatDate(invite.revokedAt) }})
              </template>
              <template v-else>
                {{ formatDate(invite.expiresAt) }}
              </template>
            </td>

            <td class="py-0! px-2! min-w-0! space-x-2">
              <BaseTooltip
                v-if="isInviteActive(invite)"
                :content="t('groups.actions.copy_link')"
                placement="bottom"
              >
                <BaseButton
                  variant="ghost"
                  size="sm"
                  :icon="copiedId === invite.id ? Check : Copy"
                  @click="copyLink(invite.id, invite.token)"
                />
              </BaseTooltip>

              <BaseTooltip
                v-if="isInviteActive(invite)"
                :content="t('groups.actions.revoke')"
                placement="bottom"
              >
                <BaseButton
                  variant="ghost"
                  size="sm"
                  :icon="Undo2"
                  @click="revokeInvite(invite.id)"
                />
              </BaseTooltip>
            </td>
          </tr>
        </tbody>
      </table>
    </BaseTableWrapper>
  </div>
</template>
