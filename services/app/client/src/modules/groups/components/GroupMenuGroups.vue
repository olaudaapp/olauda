<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { GroupIcon } from '@/common/icons';
import {
  useGroups,
  type UserGroup,
} from '@/modules/groups/composables/useGroups';

const props = defineProps<{ group: UserGroup }>();

defineEmits<{ open: [groupId: string]; showAll: [] }>();

/** The group on screen included. */
const LISTED_GROUPS = 3;

const { t } = useI18n();
const { groupsByVisit } = useGroups();

const listedGroups = computed(() =>
  [
    props.group,
    ...groupsByVisit.value.filter(({ id }) => id !== props.group.id),
  ].slice(0, LISTED_GROUPS),
);
</script>

<!-- The groups to switch to at the top of a group's menu: the one on screen,
     those visited last, and the way to all of them. -->
<template>
  <BaseMenuButton
    v-for="listed in listedGroups"
    :key="listed.id"
    is-select
    optional-icon
    :active="listed.id === group.id"
    class="pl-2.5! max-md:pl-4!"
    @click="$emit('open', listed.id)"
  >
    <template #icon="{ size }">
      <BaseAvatar
        :name="listed.name"
        :picture="listed.avatarUrl"
        :size="size / 4"
        aria-hidden="true"
      />
    </template>
    {{ listed.name }}
  </BaseMenuButton>

  <BaseMenuButton :icon="GroupIcon" @click="$emit('showAll')">
    {{ t('groups.actions.show_all') }}
  </BaseMenuButton>
</template>
