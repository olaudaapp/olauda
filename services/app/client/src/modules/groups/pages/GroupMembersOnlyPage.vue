<script setup lang="ts">
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { UsersRound } from '@lucide/vue';
import { useGroups } from '@/modules/groups/composables/useGroups';

const { t } = useI18n();
const router = useRouter();
const { homeRoute } = useGroups();

function goHome() {
  void router.push(homeRoute.value);
}
</script>

<!-- Shown for every page of a group the visitor is not in. -->
<template>
  <BaseEmptyState
    :icon="UsersRound"
    class="flex-1 px-4"
    :primary-action="goHome"
  >
    {{ t('groups.members_only.title') }}
    <template #message>{{ t('groups.members_only.description') }}</template>
    <template #primary-action-label>{{
      t('groups.actions.go_to_groups')
    }}</template>
  </BaseEmptyState>
</template>
