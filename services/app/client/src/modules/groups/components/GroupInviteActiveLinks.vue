<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import type { GroupInviteLog } from '@/modules/groups/types';
import {
  invitesByCreator,
  type InviteCreator,
} from '@/modules/groups/utils/invites';

const props = defineProps<{
  invites: GroupInviteLog[];
  deletingIds: string[];
}>();

defineEmits<{
  delete: [ids: string[]];
  back: [];
}>();

const { t } = useI18n();
const userStore = useUserStore();

const creators = computed(() => invitesByCreator(props.invites));

function label({ userId, name }: InviteCreator): string {
  if (userId && userId === userStore.user?.id) return t('groups.members.you');
  return name ?? t('common.unknown');
}

function isDeleting({ inviteIds }: InviteCreator): boolean {
  return inviteIds.some((id) => props.deletingIds.includes(id));
}
</script>

<template>
  <div>
    <p class="mb-3 text-pretty">
      {{
        creators.length
          ? t('groups.invites.active.description')
          : t('groups.invites.active.empty')
      }}
    </p>

    <ul>
      <li
        v-for="creator in creators"
        :key="creator.userId ?? ''"
        class="flex items-center gap-3 py-2.5"
      >
        <BaseAvatar
          :name="creator.name ?? t('common.unknown')"
          :picture="creator.picture"
          :person-id="creator.userId ?? undefined"
          :size="10"
        />
        <div class="min-w-0 flex-1">
          <div class="truncate type-item">
            {{ label(creator) }}
          </div>
          <div class="type-secondary">
            {{ t('groups.invites.active.count', creator.inviteIds.length) }}
          </div>
        </div>
        <BaseButton
          surface
          :loading="isDeleting(creator)"
          @click="$emit('delete', creator.inviteIds)"
        >
          {{ t('common.actions.delete') }}
        </BaseButton>
      </li>
    </ul>

    <BaseButton form surface class="mt-4 w-full" @click="$emit('back')">
      {{ t('common.actions.back') }}
    </BaseButton>
  </div>
</template>
