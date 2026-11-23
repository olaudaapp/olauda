<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { computed } from 'vue';
import type { Task } from '@/modules/tasks/types';

/** What the dialog tells about a task, or about a note, which has the same. */
type CreatedContent = Pick<
  Task,
  'createdAt' | 'updatedAt' | 'createdBy' | 'createdByName' | 'createdByEmail'
>;
import { formatDate as formatRelativeDate } from '@/common/utils/formatDate';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { groupMemberRoute } from '@/modules/groups/utils/routes';

const props = defineProps<{
  open: boolean;
  item: CreatedContent | null;
  isSuperAdmin?: boolean;
  title?: string;
}>();

const emit = defineEmits<{ cancel: [] }>();

const { t } = useI18n();
const groupId = useGroupPageId();

function formatDate(iso: string | undefined): string {
  if (!iso) return t('tasks.info.not_edited');
  return formatRelativeDate(iso);
}

const showUpdated = computed(() => {
  if (!props.item?.createdAt || !props.item?.updatedAt) return false;
  const diff = Math.abs(
    new Date(props.item.updatedAt).getTime() -
      new Date(props.item.createdAt).getTime(),
  );
  return diff > 30_000;
});
</script>

<template>
  <BaseModal :open="open" sheet @cancel="emit('cancel')">
    <template #title>
      {{ title ?? t('tasks.info.title') }}
    </template>

    <template #content>
      <dl class="flex flex-col gap-4">
        <div>
          <dt class="text-sm text-on-ghost-muted font-normal">
            {{ t('tasks.info.created') }}
          </dt>
          <dd class="text-base text-on-ghost font-medium">
            {{ formatDate(item?.createdAt) }}
          </dd>
        </div>

        <div>
          <dt class="text-sm text-on-ghost-muted font-normal">
            {{ t('tasks.info.edited') }}
          </dt>
          <dd class="text-base text-on-ghost font-medium">
            <span v-if="showUpdated">{{ formatDate(item?.updatedAt) }}</span>
            <span v-else class="text-on-ghost-muted">{{
              t('tasks.info.not_edited')
            }}</span>
          </dd>
        </div>

        <div>
          <dt class="text-sm text-on-ghost-muted font-medium">
            {{ t('tasks.info.created_by') }}
          </dt>
          <dd class="text-base text-on-ghost font-medium">
            <BaseLink
              v-if="item?.createdBy && item.createdByName"
              :to="groupMemberRoute(groupId, item.createdBy)"
              @click="emit('cancel')"
              >{{ item.createdByName }}</BaseLink
            >
            <template v-else>{{
              item?.createdByName || t('common.select.unknown')
            }}</template>
            <span
              v-if="isSuperAdmin && item?.createdByEmail"
              class="text-on-ghost-muted text-sm ml-0.5"
            >
              ({{ item?.createdByEmail }})
            </span>
          </dd>
        </div>
      </dl>
    </template>
  </BaseModal>
</template>
