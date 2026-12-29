<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { apiErrorMessage } from '@/api/errors';
import { toastError } from '@/api/toastError';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useLoadErrorToast } from '@/common/composables/useLoadErrorToast';
import { useSession } from '@/modules/auth/composables/useSession';
import { useGroups } from '@/modules/groups/composables/useGroups';
import {
  groupKeys,
  groupPermissionsQuery,
} from '@/modules/groups/utils/groupQueries';
import type {
  ConfigurablePermissionKey,
  PermissionMatrix,
  PermissionRole,
} from '@/modules/groups/types';

const i18n = useI18n();
const { t } = i18n;

const props = defineProps<{
  canManage: boolean;
}>();

interface PermissionSection {
  category: 'general' | 'content' | 'moderation';
  /** Mirrors `Permission::lowest_role`, which the server enforces. */
  permissions: { key: ConfigurablePermissionKey; lowestRole: PermissionRole }[];
}

const PERMISSION_SECTIONS: PermissionSection[] = [
  {
    category: 'general',
    permissions: [
      { key: 'edit_group_profile', lowestRole: 'user' },
      { key: 'invite_members', lowestRole: 'user' },
      { key: 'edit_subjects_courses', lowestRole: 'moderator' },
      { key: 'edit_schedule', lowestRole: 'moderator' },
    ],
  },
  {
    category: 'content',
    permissions: [
      { key: 'create_items', lowestRole: 'user' },
      { key: 'create_notes', lowestRole: 'user' },
      { key: 'share_outside', lowestRole: 'user' },
      { key: 'manage_notes', lowestRole: 'user' },
      { key: 'manage_schedule_changes', lowestRole: 'user' },
      { key: 'manage_announcements', lowestRole: 'moderator' },
    ],
  },
  {
    category: 'moderation',
    permissions: [
      { key: 'moderate_members', lowestRole: 'moderator' },
      { key: 'mute_members', lowestRole: 'moderator' },
      { key: 'edit_other_content', lowestRole: 'user' },
      { key: 'delete_other_content', lowestRole: 'moderator' },
    ],
  },
];

const ROLES: { role: PermissionRole; label: string }[] = [
  { role: 'user', label: 'all' },
  { role: 'moderator', label: 'moderators' },
  { role: 'admin', label: 'admins' },
];

function roleOptions(lowestRole: PermissionRole) {
  const lowest = ROLES.findIndex(({ role }) => role === lowestRole);
  return ROLES.slice(lowest).map(({ role, label }) => ({
    label: t(`groups.permissions.options.${label}`),
    value: role,
  }));
}

const queryClient = useQueryClient();
const { checkAuthStatus } = useSession();
const { activeGroupPermissions } = useGroups();
const groupId = useGroupPageId();

// Only managers may call the admin endpoint; everyone else gets the
// read-only matrix that the group status already carries.
const query = useQuery(
  computed(() => ({
    ...groupPermissionsQuery(groupId),
    enabled: props.canManage,
  })),
);
const permissions = computed<PermissionMatrix | null>(() =>
  props.canManage ? (query.data.value ?? null) : activeGroupPermissions.value,
);
const loading = computed(() => props.canManage && query.isPending.value);

useLoadErrorToast(query, (error) =>
  apiErrorMessage(error, t('groups.errors.load_permissions')),
);

const save = useMutation({
  mutationFn: (change: Partial<PermissionMatrix>) =>
    unwrap(
      api.PATCH('/groups/{group_id}/admin/permissions', {
        params: { path: { group_id: groupId } },
        body: { permissions: change },
      }),
    ),
  onMutate: (change) => {
    const key = groupKeys.permissions(groupId);
    void queryClient.cancelQueries({ queryKey: key });
    const previous = queryClient.getQueryData<PermissionMatrix>(key);
    queryClient.setQueryData<PermissionMatrix>(
      key,
      (current) => current && { ...current, ...change },
    );
    return { previous };
  },
  onSuccess: () => checkAuthStatus(),
  onError: (error, _, context) => {
    if (context?.previous) {
      queryClient.setQueryData(
        groupKeys.permissions(groupId),
        context.previous,
      );
    }
    toastError(error, t('groups.errors.save_permission'));
  },
  onSettled: () =>
    queryClient.invalidateQueries({
      queryKey: groupKeys.topic(groupId, 'settings'),
    }),
});
const saving = save.isPending;

function savePermission(key: ConfigurablePermissionKey, role: PermissionRole) {
  if (!props.canManage || !permissions.value) return;
  save.mutate({ [key]: role });
}
</script>

<template>
  <div>
    <p class="mb-6">
      {{
        canManage
          ? t('groups.permissions.description')
          : t('groups.permissions.owner_only')
      }}
    </p>

    <BaseLoading v-if="loading" />

    <div v-else-if="permissions" class="flex flex-col gap-4">
      <BaseSection
        v-for="section in PERMISSION_SECTIONS"
        :key="section.category"
        :title="t(`groups.permissions.categories.${section.category}`)"
      >
        <div class="list-bleed">
          <BaseList
            v-for="({ key, lowestRole }, index) in section.permissions"
            :key="key"
            :label="t(`groups.permissions.items.${key}.label`)"
            select
            :separator="index !== section.permissions.length - 1"
            :model-value="permissions[key]"
            :options="roleOptions(lowestRole)"
            :readonly="!canManage"
            :disabled="saving"
            @update:model-value="savePermission(key, $event as PermissionRole)"
          >
            <template
              v-if="i18n.te(`groups.permissions.items.${key}.description`)"
              #desc
            >
              {{ t(`groups.permissions.items.${key}.description`) }}
            </template>
          </BaseList>
        </div>
      </BaseSection>
    </div>
  </div>
</template>
