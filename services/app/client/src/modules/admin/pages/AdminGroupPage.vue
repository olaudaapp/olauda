<script setup lang="ts">
import { computed, watchEffect } from 'vue';
import { useI18n } from 'vue-i18n';
import { ArrowUpRight, ScrollText } from '@lucide/vue';
import { useAdminGroup } from '@/modules/admin/composables/useAdminGroup';
import { useAdminGroupActions } from '@/modules/admin/composables/useAdminGroupActions';
import { useAdminFormat } from '@/modules/admin/composables/useAdminFormat';
import GroupDeleteModal from '@/modules/groups/components/GroupDeleteModal.vue';
import AdminDetailFrame from '@/modules/admin/components/AdminDetailFrame.vue';
import { useBackButton } from '@/common/composables/useBackButton';
import { useStepBack } from '@/common/composables/useStepBack';

const props = defineProps<{
  groupId: string;
}>();

const { t, n } = useI18n();
useBackButton(true);
const { fmtDate, fmtDateTime } = useAdminFormat();
const { group, state, reload } = useAdminGroup(() => props.groupId);
const {
  pendingAction,
  invite,
  toggleBan,
  deleteModalOpen,
  requestDelete,
  cancelDelete,
  confirmDelete,
} = useAdminGroupActions(group);

const facts = computed(() => {
  const g = group.value;
  if (!g) return [];
  return [
    { key: 'type', value: t(`admin.groups.filters.${g.groupType}`) },
    { key: 'created', value: fmtDate(g.createdAt) },
    { key: 'members', value: n(g.memberCount) },
    { key: 'tasks', value: n(g.itemCount) },
    ...(g.bannedAt
      ? [{ key: 'banned_since', value: fmtDateTime(g.bannedAt) }]
      : []),
  ];
});

const leave = useStepBack(() => ({ name: 'admin-groups' }));

async function onConfirmDelete() {
  if (await confirmDelete()) leave();
}

watchEffect(() => {
  if (group.value) document.title = `${group.value.name} | Olauda`;
});
</script>

<template>
  <AdminDetailFrame
    v-slot="{ item: shownGroup }"
    :item="group"
    :state="state"
    :list-title="t('admin.groups.title')"
    :not-found-text="t('admin.groups.details.not_found')"
    :error-text="t('admin.groups.errors.load_group')"
    @leave="leave"
    @retry="reload"
  >
    <header class="flex items-center gap-4">
      <BaseAvatar
        :name="shownGroup.name"
        :picture="shownGroup.avatarUrl"
        :size="14"
      />
      <div class="flex min-w-0 flex-col gap-1">
        <div class="flex flex-wrap items-baseline gap-x-3">
          <h2 class="min-w-0 break-words">{{ shownGroup.name }}</h2>
          <span
            class="text-sm font-semibold"
            :class="shownGroup.bannedAt ? 'text-danger' : 'text-success'"
          >
            {{
              t(
                `admin.groups.status.${shownGroup.bannedAt ? 'banned' : 'active'}`,
              )
            }}
          </span>
        </div>
        <div class="text-on-ghost-muted break-all">
          {{ t('admin.groups.details.owner') }}
          <RouterLink
            :to="{ name: 'admin-user', params: { userId: shownGroup.ownerId } }"
            class="hover:underline"
            >{{ shownGroup.ownerEmail }}</RouterLink
          >
        </div>
        <div
          class="font-mono text-xs text-on-ghost-subtle select-all break-all"
        >
          {{ shownGroup.id }}
        </div>
      </div>
    </header>

    <dl class="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-3">
      <BaseFact
        v-for="fact in facts"
        :key="fact.key"
        :label="t(`admin.groups.details.facts.${fact.key}`)"
        >{{ fact.value }}</BaseFact
      >
    </dl>

    <section class="list-bleed">
      <BaseList
        :icon="ArrowUpRight"
        :label="t('admin.groups.actions.open')"
        :to="{
          name: 'group-home',
          params: { groupId: props.groupId },
        }"
      />

      <BaseList
        :icon="ScrollText"
        :label="t('admin.log.title')"
        :to="{ name: 'admin-log', query: { groupId: shownGroup.id } }"
        :separator="false"
      />
    </section>

    <section class="flex flex-col gap-2">
      <BaseButton
        form
        surface
        :disabled="pendingAction !== null"
        @click="invite"
      >
        {{ t('groups.actions.invite') }}
      </BaseButton>

      <BaseButton
        v-if="shownGroup.bannedAt"
        form
        variant="ghost"
        surface
        :loading="pendingAction === 'unban'"
        :disabled="pendingAction !== null"
        @click="toggleBan"
      >
        {{ t('admin.groups.actions.unban') }}
      </BaseButton>

      <BaseButton
        v-else
        form
        variant="danger"
        :loading="pendingAction === 'ban'"
        :disabled="pendingAction !== null"
        @click="toggleBan"
      >
        {{ t('admin.groups.actions.ban') }}
      </BaseButton>

      <BaseButton
        form
        variant="danger"
        :loading="pendingAction === 'delete'"
        :disabled="pendingAction !== null"
        @click="requestDelete"
      >
        {{ t('groups.actions.delete') }}
      </BaseButton>
    </section>
  </AdminDetailFrame>

  <GroupDeleteModal
    :open="deleteModalOpen"
    :group-name="group?.name ?? ''"
    :member-count="group?.memberCount"
    :item-count="group?.itemCount"
    :loading="pendingAction === 'delete'"
    @cancel="cancelDelete"
    @confirm="onConfirmDelete"
  />
</template>
