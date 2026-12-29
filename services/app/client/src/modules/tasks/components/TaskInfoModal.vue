<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { computed } from 'vue';
import type { Task } from '@/modules/tasks/types';

/** What the dialog tells about a task, or about a note, which has the same. */
type CreatedContent = Pick<
  Task,
  'createdAt' | 'updatedAt' | 'createdBy' | 'createdByName' | 'createdByEmail'
> & {
  editors?: Task['editors'];
};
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
  if (props.item?.editors?.length) return true;
  if (!props.item?.createdAt || !props.item?.updatedAt) return false;
  const diff = Math.abs(
    new Date(props.item.updatedAt).getTime() -
      new Date(props.item.createdAt).getTime(),
  );
  return diff > 30_000;
});
</script>

<template>
  <BaseModal
    :title="title ?? t('tasks.info.title')"
    :open="open"
    sheet
    @cancel="emit('cancel')"
  >
    <template #content>
      <dl class="flex flex-col gap-4">
        <BaseFact :label="t('tasks.info.created')">{{
          formatDate(item?.createdAt)
        }}</BaseFact>

        <BaseFact :label="t('tasks.info.edited')"
          ><span v-if="showUpdated">{{ formatDate(item?.updatedAt) }}</span>
          <span v-else class="text-on-ghost-muted">{{
            t('tasks.info.not_edited')
          }}</span></BaseFact
        >

        <BaseFact :label="t('tasks.info.created_by')"
          ><BaseLink
            v-if="item?.createdBy && item.createdByName"
            :to="groupMemberRoute(groupId, item.createdBy)"
            @click="emit('cancel')"
            >{{ item.createdByName }}</BaseLink
          >
          <template v-else>{{
            item?.createdByName || t('common.unknown')
          }}</template>
          <span
            v-if="isSuperAdmin && item?.createdByEmail"
            class="type-secondary ml-0.5"
          >
            ({{ item?.createdByEmail }})
          </span></BaseFact
        >

        <BaseFact
          v-if="item?.editors?.length"
          :label="t('tasks.info.edited_by')"
          ><ul class="flex flex-col gap-1">
            <li
              v-for="(editor, index) in item.editors"
              :key="editor.id ?? index"
            >
              <BaseLink
                v-if="editor.id && editor.name"
                :to="groupMemberRoute(groupId, editor.id)"
                @click="emit('cancel')"
                >{{ editor.name }}</BaseLink
              >
              <template v-else>{{
                editor.name || t('common.unknown')
              }}</template>
              <span
                v-if="isSuperAdmin && editor.email"
                class="type-secondary ml-0.5"
              >
                ({{ editor.email }})
              </span>
            </li>
          </ul></BaseFact
        >
      </dl>
    </template>
  </BaseModal>
</template>
