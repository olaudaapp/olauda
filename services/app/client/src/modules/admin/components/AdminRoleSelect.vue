<script setup lang="ts">
import {
  useRoleChange,
  type RoleHolder,
} from '@/modules/admin/composables/useRoleChange';
import type { MemberRole } from '@/modules/admin/types';

defineProps<{ holder: RoleHolder }>();

const { roleOptions, changeRole, isChanging } = useRoleChange();
</script>

<!-- The role someone has in a group; choosing another one gives it to them. -->
<template>
  <BaseSelect
    class="-my-1 max-md:-mr-2 md:-ml-3 md:w-36"
    :form="false"
    classes="w-full pl-3! text-sm max-md:gap-1! max-md:pr-2!"
    :model-value="holder.role"
    :options="roleOptions(holder)"
    :disabled="!holder.assignableRoles.length || isChanging(holder)"
    title="Role"
    :name="`Role of ${holder.email} in ${holder.groupName}`"
    @update:model-value="(role) => changeRole(holder, role as MemberRole)"
  />
</template>
